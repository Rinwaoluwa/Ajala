import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, StatusBar, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { photoShape, rememberPhotoShape } from '@core/media/photoShapes';

import { Pager } from '../layout/Pager';
import { PaginationDots } from '../ui/PaginationDots';
import { Text } from '../ui/Text';

/**
 * A post's photos full screen (tapped from a card or the post page): black
 * behind, swipe between them, and zoom. The dots and "2 of 4" sit at the foot.
 *
 * Zooming is the phone's own, as in its Photos (Apple's gesture table, and what
 * people try first on any photo: Baymard's mobile image research):
 *
 *   - **Pinch** to zoom, up to 4×, toward where the fingers are: what is
 *     between them stays between them, and moves with them.
 *   - **Double-tap** to zoom in to 2.5× on the place tapped, and again to zoom
 *     back out. It is also the way to zoom with one finger, for someone who
 *     cannot pinch (WCAG 2.5.1).
 *   - **Drag** a zoomed photo about. It stops at the photo's own edges (not the
 *     screen's: nothing but black is beyond them) and glides a little when let
 *     go.
 *   - **Pull down** to close: the photo comes with the finger and the black
 *     thins, and past a short way, or flicked, it closes. Let go sooner and it
 *     settles back. Only while the photo is not zoomed. The × at the top closes
 *     it too, and so does the system back gesture.
 *
 * Zoom is per photo and resets when it leaves the screen, so every page opens
 * at its natural size. All of it runs on the UI thread. While a photo is zoomed
 * the pages do not swipe: a sideways drag moves the photo.
 *
 * Opened from a photo in a list (`origin`), the photo itself grows from its
 * place to the full width while black fades in behind it, as the reference
 * recording does (docs/design/feed-post-motion.md §6): 220ms, easing out, most
 * of the way in the first 100ms. Scale and position only. Then the pager takes
 * over in the same frame. It closes with a short fade. With Reduce Motion it
 * fades in instead of growing. Without `origin` it opens with the system's fade,
 * as it always has (the post page, a chat).
 *
 * Its gestures have a root of their own: on Android a modal is a window apart,
 * and gestures inside it are not heard without one.
 */

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
/** Zooming in or back out on a double-tap, and a photo settling. */
const ZOOM = { duration: 220, easing: Easing.out(Easing.cubic) } as const;
/** A pull down is taken after this far; sideways this far first, and it is the pages' swipe. */
const PULL_GRAB = 12;
const PULL_SIDEWAYS = 16;
/** Pulled this far, or flicked this fast (points a second), it closes when let go. */
const PULL_CLOSES = 110;
const PULL_FLICK = 900;

export type PhotoViewerProps = {
  images: string[];
  /** Which photo opens first. */
  initialIndex: number;
  isPresented: boolean;
  onDismiss: () => void;
  /** Said for each photo: "Sunset hike, photo 2 of 4". */
  label?: string;
  /**
   * Where the tapped photo sits on screen (`CardPhotos`' `onOpen`): the
   * viewer opens by growing it from there. Left out, it fades in.
   */
  origin?: PhotoOrigin | null;
  /**
   * Smaller copies of the same photos, already on screen behind the viewer
   * (the feed's card size): what grows, and what holds each page until its
   * full-size photo has loaded.
   */
  previews?: string[];
};

/** A photo's frame in the window, its corner radius, and its own width ÷ height once known. */
export type PhotoOrigin = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  aspect: number | null;
};

const OPEN_MS = 220;
const CLOSE_MS = 160;
/** How long the opening waits to be told its window is on screen before starting anyway. */
const OPEN_FALLBACK_MS = 400;

/** The viewer's controls sit on a dark disc or pill with a faint light rim, readable over any photo. */
const CONTROL_FILL = 'rgba(0,0,0,0.55)';
const CONTROL_RIM = 'rgba(255,255,255,0.35)';

export function PhotoViewer({
  images,
  initialIndex,
  isPresented,
  onDismiss,
  label,
  origin = null,
  previews,
}: PhotoViewerProps) {
  // Opened from a photo's place, the viewer draws its own opening and closing over the
  // screen behind it; otherwise the system's fade does both.
  //
  // Which it is holds until the viewer is next opened, not just while `origin` is set. The feed
  // forgets the photo's place in the same breath as it closes the viewer, and the system keeps
  // a modal on screen until it has finished leaving: one that followed `origin` turned, on its
  // way out, into the plain kind (opaque, white, with the system's fade), and the screen
  // flashed white over the feed a moment after the photo had gone.
  const [own, setOwn] = useState(origin !== null);
  if (isPresented && own !== (origin !== null)) setOwn(origin !== null);
  // The window takes a few frames to appear after it is asked for. The opening waits for it
  // (`onShow`): started any sooner, most of the photo's growth had already run unseen, and
  // the first frame on screen was a nearly full-size photo on black.
  const [onScreen, setOnScreen] = useState(false);
  if (!isPresented && onScreen) setOnScreen(false);
  return (
    <Modal
      visible={isPresented}
      animationType={own ? 'none' : 'fade'}
      presentationStyle="overFullScreen"
      transparent={own}
      statusBarTranslucent
      onShow={() => setOnScreen(true)}
      onRequestClose={onDismiss}
    >
      {/* A modal is a window of its own on Android: gestures inside it need their own root. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        {/* Mounted afresh each time the modal opens, so it starts on the tapped photo. */}
        <Viewer
          images={images}
          initialIndex={initialIndex}
          onDismiss={onDismiss}
          label={label}
          origin={origin}
          previews={previews}
          onScreen={onScreen}
        />
      </GestureHandlerRootView>
    </Modal>
  );
}

function Viewer({
  images,
  initialIndex,
  onDismiss,
  label,
  origin = null,
  previews,
  onScreen,
}: Omit<PhotoViewerProps, 'isPresented'> & {
  /** The viewer's window has appeared: its own opening may begin. */
  onScreen: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(initialIndex);
  const progress = useSharedValue(initialIndex);
  // Which page is zoomed, if one is: the pages do not swipe then, nor does a pull down close.
  const [zoomedPage, setZoomedPage] = useState<number | null>(null);
  const zoomed = zoomedPage === index;
  const changePage = useCallback((next: number) => {
    setIndex(next);
    // A page left is back at its natural size.
    setZoomedPage(null);
  }, []);
  const noteZoom = useCallback(
    (page: number, isZoomed: boolean) => setZoomedPage((was) => (isZoomed ? page : was === page ? null : was)),
    [],
  );
  // How far the photo has been pulled down, in points.
  const pull = useSharedValue(0);
  const pullFrom = useSharedValue(0);

  // Its own opening (see the header): 0 as the photo leaves its place, 1 once it has landed.
  const own = origin !== null;
  const grows = own && !reduceMotion && origin.width > 0 && origin.height > 0;
  const opened = useSharedValue(own ? 0 : 1);
  const closing = useSharedValue(1);
  // The growing photo stays until the pager under it has had a frame to draw.
  const [landed, setLanded] = useState(!grows);
  // The status bar is white only while the black is behind it: from the moment the opening
  // begins until the closing does. Tied to the viewer simply being mounted, the clock went
  // white over a light screen a few frames before the black arrived, and stayed white over
  // it for most of a second after the photo had gone (the system is slow to say a modal has
  // left).
  const [lightBar, setLightBar] = useState(!own);
  // Begun once the window is on screen, or after a short wait should the system never say so:
  // a viewer that never opened would be a black hole in the app. Once only.
  const started = useRef(false);
  const begin = useCallback(() => {
    if (started.current) return;
    started.current = true;
    setLightBar(true);
    opened.set(
      withTiming(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(setLanded)(true);
      }),
    );
  }, [opened]);
  useEffect(() => {
    if (!own) return;
    if (onScreen) {
      begin();
      return;
    }
    const timer = setTimeout(begin, OPEN_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [own, onScreen, begin]);

  const close = useCallback(() => {
    setLightBar(false);
    if (!own) {
      onDismiss();
      return;
    }
    closing.set(
      withTiming(0, { duration: CLOSE_MS, easing: Easing.in(Easing.quad) }, (finished) => {
        if (finished) runOnJS(onDismiss)();
      }),
    );
  }, [own, closing, onDismiss]);

  // A pull down closes it (see the header). One finger, and only a drag that sets off
  // downwards: sideways is the pages' swipe, two fingers a pinch. The pages' own scroller
  // does not take an up-and-down drag, so this one does.
  const pullDown = Gesture.Pan()
    .enabled(!zoomed)
    .maxPointers(1)
    .activeOffsetY(PULL_GRAB)
    .failOffsetY(-PULL_GRAB)
    .failOffsetX([-PULL_SIDEWAYS, PULL_SIDEWAYS])
    .onStart((e) => {
      cancelAnimation(pull);
      // From where it was taken, not where the finger first came down: no jump as it is taken.
      pullFrom.set(e.translationY);
    })
    .onUpdate((e) => {
      pull.set(Math.max(0, e.translationY - pullFrom.value));
    })
    .onEnd((e, finished) => {
      if (finished && (pull.value > PULL_CLOSES || e.velocityY > PULL_FLICK)) {
        // On its way out it carries on a little the way it was going.
        pull.set(withTiming(pull.value + height * 0.12, { duration: CLOSE_MS, easing: Easing.out(Easing.quad) }));
        runOnJS(close)();
      } else {
        pull.set(withTiming(0, ZOOM));
      }
    });

  const rootStyle = useAnimatedStyle(() => ({ opacity: closing.value }));
  // Black by three quarters of the way, as the recording's feed is. It thins as the photo is
  // pulled down, so what is behind shows through: letting go there closes it.
  const backdropStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(opened.value, [0, 0.75], [0, 1], Extrapolation.CLAMP) *
      interpolate(pull.value, [0, height * 0.5], [1, 0.4], Extrapolation.CLAMP),
  }));
  // The pager appears the moment the growing photo lands on it; with nothing growing
  // (Reduce Motion) it fades in with the black. Pulled down, it comes with the finger and
  // draws in a little.
  const pagerStyle = useAnimatedStyle(() => ({
    opacity: grows ? (opened.value >= 1 ? 1 : 0) : opened.value,
    transform: [
      { translateY: pull.value },
      { scale: interpolate(pull.value, [0, height], [1, 0.7], Extrapolation.CLAMP) },
    ],
  }));
  // The × and the count are out of the way as soon as the photo is on the move.
  const controlsStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(opened.value, [0.6, 1], [0, 1], Extrapolation.CLAMP) *
      interpolate(pull.value, [0, 60], [1, 0], Extrapolation.CLAMP),
  }));

  const renderPage = useCallback(
    (uri: string, i: number) => (
      <ZoomablePhoto
        uri={uri}
        preview={previews?.[i]}
        width={width}
        height={height}
        active={i === index}
        onZoom={(isZoomed) => noteZoom(i, isZoomed)}
        accessibilityLabel={label ? `${label}, photo ${i + 1} of ${images.length}` : undefined}
      />
    ),
    [width, height, index, label, images.length, previews, noteZoom],
  );

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: own ? 'transparent' : '#000' }, rootStyle]}>
      {lightBar ? <StatusBar barStyle="light-content" animated /> : null}
      {own ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, backdropStyle]}
        />
      ) : null}
      <GestureDetector gesture={pullDown}>
        <Animated.View style={[{ flex: 1 }, pagerStyle]}>
          <Pager
            pages={images}
            keyOf={(uri) => uri}
            renderPage={renderPage}
            index={index}
            onIndexChange={changePage}
            progress={progress}
            // A zoomed photo's sideways drag moves the photo, never the pages.
            scrollEnabled={!zoomed}
            style={{ flex: 1 }}
          />
        </Animated.View>
      </GestureDetector>
      {grows && !landed ? (
        <GrowingPhoto
          uri={previews?.[initialIndex] ?? images[initialIndex]}
          origin={origin}
          screen={{ width, height }}
          opened={opened}
        />
      ) : null}
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, controlsStyle]}>
        {/* A plain style, not a function: the class-name interop drops function styles on Pressable. */}
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={close}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={{
            position: 'absolute',
            top: insets.top + 8,
            right: 16,
            width: 40,
            height: 40,
            borderRadius: 20,
            // A dark disc with a faint light rim: the white × reads on a white photo (where a
            // pale disc vanished) and on a black one (where the rim still shows its edge).
            backgroundColor: CONTROL_FILL,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: CONTROL_RIM,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="close" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        {images.length > 1 ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: Math.max(insets.bottom, 16) + 8,
              alignItems: 'center',
              gap: 10,
            }}
          >
            {/* On the same dark pill as the ×, so the dots and the count read on a white photo too. */}
            <View
              style={{
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: CONTROL_FILL,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: CONTROL_RIM,
              }}
            >
              <PaginationDots count={images.length} progress={progress} activeIndex={index} onSurface />
              <Text variant="bodyXs" style={{ color: '#FFFFFF' }}>
                {`${index + 1} of ${images.length}`}
              </Text>
            </View>
          </View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

/**
 * The tapped photo on its way from its place in the feed to the full width.
 *
 * It is laid out once, at the frame the pager will show it in (fitted to the
 * screen at its own shape), and moved by transform alone: the box is scaled
 * down and shifted onto the tile it came from, and the photo inside is scaled
 * the other way so it is never squashed (it only shows more of itself as the
 * tile's crop opens up). The corners square off on the way.
 */
function GrowingPhoto({
  uri,
  origin,
  screen,
  opened,
}: {
  uri: string;
  origin: PhotoOrigin;
  screen: { width: number; height: number };
  opened: SharedValue<number>;
}) {
  // Its own shape once known; until then the tile's, so nothing jumps.
  const aspect = origin.aspect ?? origin.width / origin.height;
  const fitWidth = Math.min(screen.width, screen.height * aspect);
  const fitHeight = fitWidth / aspect;
  const left = (screen.width - fitWidth) / 2;
  const top = (screen.height - fitHeight) / 2;
  // From: the tile, as a scale and a shift of the fitted frame.
  const fromX = origin.x + origin.width / 2 - (left + fitWidth / 2);
  const fromY = origin.y + origin.height / 2 - (top + fitHeight / 2);
  const fromScaleX = origin.width / fitWidth;
  const fromScaleY = origin.height / fitHeight;
  // The photo covers its tile: scaled by whichever side needs more.
  const fromPhoto = Math.max(fromScaleX, fromScaleY);
  const radius = origin.radius;

  const box = useAnimatedStyle(() => {
    const t = opened.value;
    const sx = fromScaleX + (1 - fromScaleX) * t;
    return {
      borderRadius: (radius * (1 - t)) / sx,
      transform: [
        { translateX: fromX * (1 - t) },
        { translateY: fromY * (1 - t) },
        { scaleX: sx },
        { scaleY: fromScaleY + (1 - fromScaleY) * t },
      ],
    };
  });
  const photo = useAnimatedStyle(() => {
    const t = opened.value;
    const sx = fromScaleX + (1 - fromScaleX) * t;
    const sy = fromScaleY + (1 - fromScaleY) * t;
    const m = fromPhoto + (1 - fromPhoto) * t;
    return { transform: [{ scaleX: m / sx }, { scaleY: m / sy }] };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left, top, width: fitWidth, height: fitHeight, overflow: 'hidden' }, box]}
    >
      <Animated.View style={[{ flex: 1 }, photo]}>
        <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" cachePolicy="memory-disk" />
      </Animated.View>
    </Animated.View>
  );
}

/**
 * One photo, fitted to the screen, that can be zoomed and dragged (see the
 * header). The gestures are heard by a still view the size of the screen, and
 * move the photo inside it: read from a view that was itself moving, where the
 * fingers are could not be told.
 *
 * The sums, with everything measured from the screen's centre: a point `p` of
 * the photo is drawn at `t + s·p` (shift, then scale). For the point under the
 * fingers to stay under them as the scale goes from `s0` to `s1`, the shift
 * becomes `f1 − (s1 / s0)·(f0 − t0)`, where `f0` is where the fingers were when
 * they came down and `f1` where they are now.
 */
function ZoomablePhoto({
  uri,
  preview,
  width,
  height,
  active,
  onZoom,
  accessibilityLabel,
}: {
  uri: string;
  /** A smaller copy already loaded, shown until the full-size photo is. */
  preview?: string;
  width: number;
  height: number;
  active: boolean;
  /** Told when the photo becomes zoomed, and when it is back at its natural size. */
  onZoom: (zoomed: boolean) => void;
  accessibilityLabel?: string;
}) {
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  // What a pinch began from: the scale, the shift, and where the fingers were.
  const pinchScale = useSharedValue(1);
  const pinchTx = useSharedValue(0);
  const pinchTy = useSharedValue(0);
  const pinchX = useSharedValue(0);
  const pinchY = useSharedValue(0);
  // What a drag began from.
  const dragTx = useSharedValue(0);
  const dragTy = useSharedValue(0);
  // The photo's own width ÷ height: its edges are where a drag stops. The card-size copy's,
  // if that has been seen; until either is known, the screen's.
  const aspect = useSharedValue(photoShape(uri) ?? photoShape(preview) ?? width / height);
  // The drag only takes the finger once the photo is zoomed; otherwise the pager swipes.
  const [zoomed, setZoomed] = useState(false);
  const zoomedIs = (next: boolean) => {
    setZoomed(next);
    onZoom(next);
  };

  // Swiped away: the photo comes back at its natural size next time it is seen.
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) setZoomed(false);
  }
  // Its size and place are put back once the page has left, not while drawing: the library
  // warns of a shared value written during a render, and did at every swipe.
  useEffect(() => {
    if (active) return;
    cancelAnimation(scale);
    cancelAnimation(tx);
    cancelAnimation(ty);
    scale.set(1);
    tx.set(0);
    ty.set(0);
  }, [active, scale, tx, ty]);

  /** How far the photo may be shifted each way at a scale: until its own edge meets the screen's. */
  const reach = (s: number) => {
    'worklet';
    const fitWidth = Math.min(width, height * aspect.value);
    const fitHeight = fitWidth / aspect.value;
    return { x: Math.max(0, (fitWidth * s - width) / 2), y: Math.max(0, (fitHeight * s - height) / 2) };
  };
  const within = (value: number, limit: number) => {
    'worklet';
    return Math.min(Math.max(value, -limit), limit);
  };
  const settle = () => {
    'worklet';
    scale.set(withTiming(1, ZOOM));
    tx.set(withTiming(0, ZOOM));
    ty.set(withTiming(0, ZOOM));
    runOnJS(zoomedIs)(false);
  };

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      cancelAnimation(scale);
      cancelAnimation(tx);
      cancelAnimation(ty);
      pinchScale.set(scale.value);
      pinchTx.set(tx.value);
      pinchTy.set(ty.value);
      pinchX.set(e.focalX - width / 2);
      pinchY.set(e.focalY - height / 2);
    })
    .onUpdate((e) => {
      const next = Math.min(Math.max(pinchScale.value * e.scale, 1), MAX_SCALE);
      const by = next / pinchScale.value;
      const most = reach(next);
      scale.set(next);
      tx.set(within(e.focalX - width / 2 - by * (pinchX.value - pinchTx.value), most.x));
      ty.set(within(e.focalY - height / 2 - by * (pinchY.value - pinchTy.value), most.y));
    })
    .onEnd(() => {
      if (scale.value <= 1.02) settle();
      else runOnJS(zoomedIs)(true);
    });

  // One finger: two are the pinch, which moves the photo with them itself.
  const drag = Gesture.Pan()
    .enabled(zoomed)
    .maxPointers(1)
    .onStart(() => {
      cancelAnimation(tx);
      cancelAnimation(ty);
      dragTx.set(tx.value);
      dragTy.set(ty.value);
    })
    .onUpdate((e) => {
      const most = reach(scale.value);
      tx.set(within(dragTx.value + e.translationX, most.x));
      ty.set(within(dragTy.value + e.translationY, most.y));
    })
    .onEnd((e, finished) => {
      if (!finished) return;
      // Let go on the move, it glides on and stops at its edge. (Not with Reduce Motion: the
      // library leaves it where it was let go.)
      const most = reach(scale.value);
      tx.set(withDecay({ velocity: e.velocityX, clamp: [-most.x, most.x] }));
      ty.set(withDecay({ velocity: e.velocityY, clamp: [-most.y, most.y] }));
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e, finished) => {
      if (!finished) return;
      if (scale.value > 1) {
        settle();
        return;
      }
      // In on the place tapped: it stays under the finger, as far as the photo's edges allow.
      const most = reach(DOUBLE_TAP_SCALE);
      scale.set(withTiming(DOUBLE_TAP_SCALE, ZOOM));
      tx.set(withTiming(within((e.x - width / 2) * (1 - DOUBLE_TAP_SCALE), most.x), ZOOM));
      ty.set(withTiming(within((e.y - height / 2) * (1 - DOUBLE_TAP_SCALE), most.y), ZOOM));
      runOnJS(zoomedIs)(true);
    });

  const gesture = Gesture.Simultaneous(pinch, drag, doubleTap);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={{ width, height }}>
        <Animated.View style={[{ width, height, alignItems: 'center', justifyContent: 'center' }, style]}>
          <Image
            source={{ uri }}
            style={{ width, height }}
            contentFit="contain"
            placeholder={preview ? { uri: preview } : undefined}
            placeholderContentFit="contain"
            cachePolicy="memory-disk"
            transition={200}
            onLoad={(e) => {
              const { width: w, height: h } = e.source;
              if (!(w > 0 && h > 0)) return;
              rememberPhotoShape(uri, w / h);
              aspect.set(w / h);
            }}
            accessibilityLabel={accessibilityLabel}
            accessible={Boolean(accessibilityLabel)}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
