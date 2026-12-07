import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  cancelAnimation,
  scrollTo,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { Host, NativeIcon, Text, icons } from '@shared/components';
import { useTheme } from '@shared/hooks/useTheme';
import { SCREEN_GUTTER } from '@shared/theme';

import { drawerLanding, drawerOffset, drawerPlaces, type DrawerPlace } from './mapDrawerMotion';

/**
 * A drawer drawn up over the foot of the map, with the map still in use above
 * it: what a search found, listed under the pins it put on the map.
 *
 * It is part of the screen, not a window over it (the app's `Sheet` is a
 * `Modal`). A modal takes every touch, so the map above one can be looked at
 * and nothing more. Here the map above the drawer still pans, zooms and takes
 * taps on its pins. Apple's and Material's guidance for a sheet over a map is
 * the same: let it rest part of the way up and leave what is behind it alive
 * (the feature's README has the sources).
 *
 * Where it rests:
 *   - Half way, to begin with: `rest` of the screen, measured up from its foot.
 *   - All the way up: to just under whatever is above it (it fills its parent,
 *     less a small gap), so the search field over the map is never covered.
 *   - Gone, below the screen.
 *
 * How it is moved:
 *   - Dragged by its head (the handle and the title), anywhere between its
 *     places. Let go, it runs to the nearest, or the way it was thrown
 *     (`drawerLanding`). Pulled well down from half way, it asks to be closed.
 *   - Half way, a drag on the list moves the drawer too: up brings it all the
 *     way up before anything scrolls, as a system sheet does.
 *   - All the way up, the list scrolls. Pulled down from its top, the drawer
 *     comes with it.
 *   - A tap on the handle switches between half way and all the way up, for
 *     anyone who would rather not drag (and for VoiceOver and TalkBack).
 *   - The ×, and Android's back button, ask to close it.
 *
 * Motion: it rises over 320ms (ease-out) and goes down over 220ms; a drag let
 * go settles in 260ms. No bounce. With Reduce Motion it fades in and out where
 * it rests and goes from place to place without travelling, though a drag still
 * moves it, since that is the person moving it.
 *
 * Its content is drawn while it is gone, as long as it is mounted: the screen
 * mounts it a little before it brings it up, so the rise is not held up by
 * drawing what is in it.
 *
 * It runs to the foot of the screen and is in front of whatever floats there:
 * the tab bar. Both systems put a sheet in front of the bar, never behind it,
 * where the bar would lie across the list (the README has the sources). The
 * bar is drawn over every page by the tabs' layout, so the drawer cannot be
 * drawn over it. It keeps `footCover` at how far up from the foot of the
 * screen it reaches instead, a frame at a time, and the bar steps out of the
 * way while that is as high as the bar: gone a frame after the drawer's edge
 * reaches it, back a frame after the edge is below it again. The list's end
 * is padded clear of the home indicator.
 *
 * `scrollTo` brings a point of the list to the top of what shows, in either
 * place. Half way that needs room the list does not have of its own: the
 * drawer is all there, its lower part below the screen, so the list's last
 * screenful cannot come up into view. Half way, then, the list's end is given
 * as much more room as is below the screen (`roomy`). All the way up the room
 * goes again, out of sight: a list that had been scrolled into it is first
 * brought back to its true end, as the drawer rises (`makeRoom`).
 */

/** Between whatever is above the drawer and its top edge, all the way up. */
const TOP_GAP = 10;
const RISE_MS = 320;
const FALL_MS = 220;
const SETTLE = { duration: 260, easing: Easing.out(Easing.cubic) };
const AT_ONCE = { duration: 0 };

export type MapDrawerHandle = {
  /** Brings a point of the content (measured down from its top) to the top of what shows. */
  scrollTo: (y: number) => void;
};

export type MapDrawerProps = {
  ref?: Ref<MapDrawerHandle>;
  /** Up, half way to begin with; or gone. It goes on being drawn while it is gone. */
  isPresented: boolean;
  /** Whether its screen is the one in front: only then is Android's back button its to take. */
  inFront: boolean;
  title: string;
  /** How much of the screen it shows at rest, in points up from the foot of the screen. */
  rest: number;
  /** Asked to go: the ×, a pull well down from half way, Android's back button. */
  onDismiss: () => void;
  /** It has gone down. */
  onClosed: () => void;
  /**
   * Kept at how far up from the foot of the screen it reaches, in points (0 while
   * it is gone), for whatever floats at the foot to give way to it: the tab bar.
   */
  footCover?: SharedValue<number>;
  /** Read out for the × and for the handle, which says what a tap on it will do. */
  labels: { close: string; expand: string; collapse: string };
  children: ReactNode;
};

export function MapDrawer({
  ref,
  isPresented,
  inFront,
  title,
  rest,
  onDismiss,
  onClosed,
  footCover,
  labels,
  children,
}: MapDrawerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  // Its own height all the way up: the room its parent gives it, less the gap above.
  const [height, setHeight] = useState(0);
  const { half, closed } = drawerPlaces(height, rest);
  const [place, setPlace] = useState<Exclude<DrawerPlace, 'closed'>>('half');
  // How far down it is, and how much of it shows (it is not drawn until it is brought up).
  const y = useSharedValue(0);
  const shown = useSharedValue(0);
  // Up, and so the person's to move. Sent down, it is nobody's: a drag already under way lets
  // go of it, so that nothing holds it back from going (it would be left where the finger had
  // it, in view and taking no touches, with its search never ended).
  const live = useSharedValue(false);
  // Where the list is, and whether this drag has taken hold of the drawer.
  const scrollY = useSharedValue(0);
  const held = useSharedValue(false);
  const list = useAnimatedRef<Animated.ScrollView>();
  // The room at the list's end, half way (see above); what is in the list, less the padding at
  // its end, and the height of the window it scrolls in; and, while a list scrolled into the
  // room is being brought back out of it, where its true end is.
  const [roomy, setRoomy] = useState(true);
  const filled = useSharedValue(0);
  const viewport = useSharedValue(0);
  const tightenAt = useSharedValue<number | null>(null);
  // Clear of the home indicator: the drawer runs to the foot of the screen, nothing over it.
  const endPad = insets.bottom + 24;

  // The latest of each, for the effects below, which outlive a render.
  const asked = useRef({ onDismiss, onClosed, place });
  useEffect(() => {
    asked.current = { onDismiss, onClosed, place };
  });

  // Brought up, sent down, or given a different size: it goes to where it should now be.
  // Sent down, it always says when it has gone (`onClosed`), whatever happens on the way: its
  // screen is waiting on that to end the search.
  const measured = useRef(false);
  const up = useRef(false);
  const wasPresented = useRef(false);
  useEffect(() => {
    const sentDown = wasPresented.current && !isPresented;
    wasPresented.current = isPresented;
    const hasClosed = () => {
      // The next time it comes up, it comes up half way.
      setPlace('half');
      setRoomy(true);
      asked.current.onClosed();
    };
    if (height === 0) {
      // Sent down before it had a size, so before it could rise: it is gone already.
      if (sentDown) hasClosed();
      return;
    }
    const places = drawerPlaces(height, rest);
    if (!measured.current) {
      // Measured for the first time: it starts out gone, wherever it is going next.
      measured.current = true;
      y.set(places.closed);
    }
    if (isPresented) {
      up.current = true;
      live.set(true);
      const to = drawerOffset(asked.current.place, places);
      if (reduceMotion) {
        y.set(to);
        shown.set(withTiming(1, { duration: 200 }));
      } else {
        shown.set(1);
        y.set(withTiming(to, { duration: RISE_MS, easing: Easing.out(Easing.cubic) }));
      }
      return;
    }
    if (!up.current) {
      if (sentDown) hasClosed();
      return;
    }
    up.current = false;
    live.set(false);
    const gone = (finished?: boolean) => {
      'worklet';
      // Gone; or stopped short while still meant to go, which counts as gone. Stopped because
      // it was brought up again (`live` is back on by then), it has not gone.
      if (finished || !live.value) scheduleOnRN(hasClosed);
    };
    if (reduceMotion) shown.set(withTiming(0, { duration: 160 }, gone));
    else y.set(withTiming(places.closed, { duration: FALL_MS, easing: Easing.in(Easing.quad) }, gone));
  }, [isPresented, height, rest, reduceMotion, y, shown, live]);

  // How far up from the foot of the screen it reaches, as it moves: what floats there (the tab
  // bar) gives way by it. Nowhere while it is not drawn, and once it is taken away (its search
  // run again with other words while it was up).
  useAnimatedReaction(
    () => (shown.value > 0 ? Math.max(0, closed - y.value) : 0),
    (reach, before) => {
      if (footCover && reach !== before) footCover.set(reach);
    },
  );
  useEffect(() => () => footCover?.set(0), [footCover]);

  useEffect(() => {
    if (!isPresented || !inFront || Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      asked.current.onDismiss();
      return true;
    });
    return () => back.remove();
  }, [isPresented, inFront]);

  useImperativeHandle(
    ref,
    () => ({ scrollTo: (to) => list.current?.scrollTo({ y: Math.max(0, to), animated: !reduceMotion }) }),
    [list, reduceMotion],
  );

  // A finger takes hold of it, moves it, and lets it go: only while it is up (`live`).
  const takeHold = () => {
    'worklet';
    if (live.value) cancelAnimation(y);
  };
  const dragBy = (dy: number) => {
    'worklet';
    if (!live.value) return;
    y.set(Math.min(closed, Math.max(0, y.value + dy)));
  };
  // The room at the list's end, for where the drawer is going.
  const makeRoom = (to: Exclude<DrawerPlace, 'closed'>) => {
    'worklet';
    if (to === 'half') {
      tightenAt.set(null);
      scheduleOnRN(setRoomy, true);
      return;
    }
    const end = Math.max(0, filled.value + endPad - viewport.value);
    if (scrollY.value <= end + 0.5) {
      // Nothing of the room is in view: it goes unseen.
      scheduleOnRN(setRoomy, false);
      return;
    }
    // The list is in the room. It comes back to its true end while the drawer rises (the
    // reaction below), and the room goes when it is there (`onScroll`).
    tightenAt.set(end);
  };
  useAnimatedReaction(
    () => tightenAt.value,
    (end, before) => {
      if (end !== null && end !== before) scrollTo(list, 0, end, !reduceMotion);
    },
  );
  const letGo = (speed: number) => {
    'worklet';
    if (!live.value) return;
    const to = drawerLanding(y.value, speed, { half, closed });
    if (to === 'closed') {
      // Its screen sends it down from wherever it has been left (`isPresented` goes off).
      scheduleOnRN(onDismiss);
      return;
    }
    y.set(withTiming(drawerOffset(to, { half, closed }), reduceMotion ? AT_ONCE : SETTLE));
    scheduleOnRN(setPlace, to);
    makeRoom(to);
  };

  // The head: always the drawer's to move.
  const headDrag = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-20, 20])
    .onStart(() => {
      'worklet';
      takeHold();
    })
    .onChange((e) => {
      'worklet';
      dragBy(e.changeY);
    })
    .onEnd((e) => {
      'worklet';
      letGo(e.velocityY);
    });

  // The list: its own scroll and the drawer's drag run side by side, and this decides whose the
  // drag is. All the way up it is the list's, except a pull down from the list's top.
  const scroll = Gesture.Native();
  const listDrag = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-20, 20])
    .simultaneousWithExternalGesture(scroll)
    .onStart(() => {
      'worklet';
      held.set(false);
    })
    .onChange((e) => {
      'worklet';
      if (y.value <= 0 && !(scrollY.value <= 0 && e.changeY > 0)) return;
      if (!held.value) {
        held.set(true);
        takeHold();
      }
      dragBy(e.changeY);
    })
    .onEnd((e) => {
      'worklet';
      if (held.value) letGo(e.velocityY);
    });

  const toggle = () => {
    if (!isPresented) return;
    const to = place === 'full' ? 'half' : 'full';
    setPlace(to);
    y.set(withTiming(drawerOffset(to, { half, closed }), reduceMotion ? AT_ONCE : SETTLE));
    scheduleOnUI(makeRoom, to);
  };

  const surfaceStyle = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: y.value }] }));
  // The list scrolls only with the drawer all the way up. Anywhere lower, a drag on it is the
  // drawer's alone: the two would otherwise both move under one finger.
  const listProps = useAnimatedProps(() => ({ scrollEnabled: y.value <= 0.5 }));
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
    // Back at its true end, all the way up: the room beyond it goes.
    const end = tightenAt.value;
    if (end !== null && e.contentOffset.y <= end + 0.5) {
      tightenAt.set(null);
      scheduleOnRN(setRoomy, false);
    }
  });

  return (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setHeight(Math.max(0, e.nativeEvent.layout.height - TOP_GAP))}
    >
      <Animated.View
        // Gone, it takes no touches and is not read out: it is still there, under the screen.
        pointerEvents={isPresented ? 'auto' : 'none'}
        accessibilityElementsHidden={!isPresented}
        importantForAccessibility={isPresented ? 'auto' : 'no-hide-descendants'}
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            top: TOP_GAP,
            bottom: 0,
            backgroundColor: theme.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            // A hairline and a soft shadow: a dark drawer on a dark map is otherwise hard to tell from it.
            borderTopWidth: StyleSheet.hairlineWidth,
            borderColor: theme.border,
            shadowColor: '#000',
            shadowOpacity: 0.14,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: -4 },
            // Over everything beside it in its layer, on Android too.
            elevation: 16,
          },
          surfaceStyle,
        ]}
      >
        <GestureDetector gesture={headDrag}>
          <View collapsable={false} style={{ paddingHorizontal: SCREEN_GUTTER }}>
            <Pressable
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel={place === 'full' ? labels.collapse : labels.expand}
              style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 8 }}
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: theme.track }} />
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Text
                variant="headingSm"
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                style={{ flexShrink: 1 }}
              >
                {title}
              </Text>
              <Pressable
                onPress={onDismiss}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={labels.close}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: theme.surfaceMuted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Host matchContents pointerEvents="none" ignoreSafeArea="all">
                  <NativeIcon source={icons.close} size={12} color={theme.foreground} />
                </Host>
              </Pressable>
            </View>
          </View>
        </GestureDetector>
        <GestureDetector gesture={listDrag}>
          <View collapsable={false} style={{ flex: 1, marginTop: 12 }}>
            <GestureDetector gesture={scroll}>
              <Animated.ScrollView
                ref={list}
                style={{ flex: 1 }}
                contentContainerStyle={{
                  paddingHorizontal: SCREEN_GUTTER,
                  paddingBottom: endPad + (roomy ? half : 0),
                }}
                animatedProps={listProps}
                onLayout={(e) => viewport.set(e.nativeEvent.layout.height)}
                onScroll={onScroll}
                scrollEventThrottle={16}
                // No rubber band: at its top, a pull down is the drawer coming down, not the list stretching.
                bounces={false}
                overScrollMode="never"
                keyboardShouldPersistTaps="handled"
              >
                <View onLayout={(e) => filled.set(e.nativeEvent.layout.height)}>{children}</View>
              </Animated.ScrollView>
            </GestureDetector>
          </View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}
