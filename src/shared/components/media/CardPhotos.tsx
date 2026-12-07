import { Image } from 'expo-image';
import { memo, useRef, useState } from 'react';
import {
  Pressable,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { photoShape, rememberPhotoShape } from '@core/media/photoShapes';
import { useTheme } from '@shared/hooks/useTheme';
import { palette } from '@shared/theme';

import { Text } from '../ui/Text';
import { cardPhotoBox, cardPhotosFrame } from './cardPhotoFrame';

/**
 * The gesture library's scroll view, animated: once the photos move it keeps the touch, so
 * swiping through them never also swipes the page to the next tab (`SwipePager`).
 */
const Pages = Animated.createAnimatedComponent(GestureScrollView);

/**
 * A post's photos at the head of its card (Home design, 24 Nov): the card's
 * whole width, one photo at a time.
 *
 *   - **Every photo whole, as Instagram shows it** (product, 7 Dec: "show the
 *     full photo like how instagram does it"): at its own shape, from 3:4
 *     upright to 1.91:1 wide (`cardPhotoFrame`). One beyond those is cut off
 *     evenly at two edges down to the nearer, as Instagram cuts it when it is
 *     posted, and is whole a tap away. Never pulled out of shape.
 *   - **The first photo decides the frame** (product, 3 and 4 Dec: "like
 *     Instagram", "the first photo should determine the card's shape"): its
 *     own shape, so it fills the frame edge to edge. Until 7 Dec the frame
 *     stopped at a square (product, 4 Dec: "there should be a max height"), so
 *     the post's details showed under its photo, and before 3 Dec it was a
 *     banner sixteen to nine that every photo was cropped to.
 *   - **One frame for all of a post's photos**: the card does not change
 *     height under the finger as they are swiped. A later photo of another
 *     shape is whole in it as well, as wide as the frame or as tall, in the
 *     middle, with the card's own colour above and below it or at its sides
 *     (`cardPhotoBox`): Instagram's carousels of mixed shapes. Nothing blurred
 *     is drawn beside a photo (product, 4 Dec). Until 7 Dec a later photo was
 *     enlarged to fill the frame and cut off to do so.
 *   - The first photo's shape comes with the post when the list has it
 *     (`aspect`), so the card is the right height from its first frame. Without
 *     it the frame is square until the photo has loaded, and settles then; the
 *     shape is kept for the run (`photoShape`), so that happens once.
 *   - A tiny copy of the first photo that is already on the phone
 *     (`placeholder`) shows until the photo itself has loaded.
 *   - More than one photo, and they are pages swiped between: the platform's
 *     own paging scroller, so the feel under the finger is the system's. It
 *     stops dead at the first and last photo (no rubber band): pulled past
 *     them, the empty strip behind showed (product, 30 Nov).
 *   - Dots at the foot say which is in front: the front one solid, the rest
 *     rings. They follow the scroll itself, on the UI thread, filling as a
 *     photo comes in. "1/4" at the foot's right counts them.
 *   - Both are white, each on a dark backing of its own, so they read on a
 *     pale photo, a dark one and the card's colour around a photo alike. Until
 *     7 Dec they sat on a soft dark fade across the frame's foot, which would
 *     have greyed the card's colour under a photo drawn whole.
 *   - One photo alone is just the photo: no dots, no count, nothing to swipe.
 *
 * It has no corners of its own: the card it heads clips it.
 *
 * `blurred` shows the photos only as a hint (a post locked to its reader).
 *
 * Tapping a photo hands back which one and where it is on screen (`onOpen`),
 * so the viewer can grow it from its place (`PhotoViewer`), where it is whole
 * and can be zoomed.
 */

/** Where a tapped photo sits in the window, for the viewer's opening. */
export type MediaFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  /** The photo's own width ÷ height, once it has loaded; null before. */
  aspect: number | null;
};

export type CardPhotosProps = {
  /** Card-size photo URLs, in order. */
  images: readonly string[];
  /**
   * The first photo's width ÷ height, when the list knows it (`fillCoverShapes`):
   * the frame is then the right height from the first frame.
   */
  aspect?: number | null;
  /** A tiny copy of the first photo, already on the phone: shown until the photo has loaded. */
  placeholder?: string | null;
  /**
   * How wide the card is, when its owner knows (the screen less its margins):
   * the pages are then the right width from the first frame. It is measured
   * all the same, and the measure wins.
   */
  width?: number;
  onOpen: (index: number, from: MediaFrame) => void;
  /** Said for each photo: "Sunset walk, photo 2 of 3". */
  label?: string;
  /** Only a hint of each photo: a post the reader may not open. */
  blurred?: boolean;
};

const DOT = 7;
const DOT_GAP = 7;
/** What the dots and the count sit on: dark enough under white on any photo, or on the card. */
const MARK_BACKING = 'rgba(0,0,0,0.55)';

function CardPhotosComponent({
  images,
  aspect: told = null,
  placeholder = null,
  width: hint,
  onOpen,
  label,
  blurred = false,
}: CardPhotosProps) {
  const { height: screenHeight } = useWindowDimensions();
  const count = images.length;
  const first = images[0];
  const [measured, setMeasured] = useState<number | null>(null);
  const width = measured ?? hint ?? 0;
  // The first photo's shape: told by the list; else as found earlier this run; else learnt as
  // the photo loads here, and the frame settles to it then.
  const [learnt, setLearnt] = useState<{ url: string; aspect: number } | null>(null);
  const shape =
    told ??
    photoShape(placeholder) ??
    photoShape(first) ??
    (learnt !== null && learnt.url === first ? learnt.aspect : null);
  const frame = cardPhotosFrame(shape, { width, screenHeight });
  const learn = (aspect: number) => {
    if (first !== undefined) setLearnt((was) => (was?.url === first ? was : { url: first, aspect }));
  };
  const x = useSharedValue(0);
  /** The photo in front, for the count. */
  const [front, setFront] = useState(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    x.set(e.contentOffset.x);
  });
  // Which photo is in front, in photos: 0, 0.4, 1 … Held at the ends, so a pull past the
  // first or last photo leaves the dots alone.
  const progress = useDerivedValue(() => (width > 0 ? Math.min(Math.max(x.value / width, 0), count - 1) : 0));
  useAnimatedReaction(
    () => Math.round(progress.value),
    (now, before) => {
      if (now !== before) scheduleOnRN(setFront, now);
    },
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    if (Math.abs(next - width) > 0.5) setMeasured(next);
  };

  if (count === 0) return null;

  return (
    // No colour of its own: around a photo drawn whole in the middle is the card's.
    <View onLayout={onLayout} style={{ aspectRatio: frame, overflow: 'hidden' }}>
      {count === 1 ? (
        <Tile
          // A new photo is a new tile: nothing learnt about the last one is kept.
          key={first}
          uri={first!}
          index={0}
          count={1}
          label={label}
          onOpen={onOpen}
          blurred={blurred}
          shape={shape}
          frame={frame}
          placeholder={placeholder}
          onShape={shape === null ? learn : undefined}
          style={{ flex: 1 }}
        />
      ) : width > 0 ? (
        <Pages
          horizontal
          pagingEnabled
          // No rubber band past the first or last photo: it showed the empty strip behind them.
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          style={{ flex: 1 }}
        >
          {images.map((uri, i) => (
            <Tile
              // By place as well as address: the same photo added twice is two pages.
              key={`${i}:${uri}`}
              uri={uri}
              index={i}
              count={count}
              label={label}
              onOpen={onOpen}
              blurred={blurred}
              // The first photo's shape is known (it made the frame); a later photo's is learnt as it loads.
              shape={i === 0 ? shape : null}
              frame={frame}
              placeholder={i === 0 ? placeholder : null}
              onShape={i === 0 && shape === null ? learn : undefined}
              style={{ width, height: '100%' }}
            />
          ))}
        </Pages>
      ) : null}

      {count > 1 ? (
        <View
          pointerEvents="none"
          // Said with each photo ("photo 2 of 4"), so not a second time here.
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          // One line at the foot: the dots in the middle and the count at the right, centred on each other.
          style={{ position: 'absolute', left: 0, right: 0, bottom: 8, alignItems: 'center', justifyContent: 'center' }}
        >
          <View
            style={{
              flexDirection: 'row',
              gap: DOT_GAP,
              paddingHorizontal: 7,
              paddingVertical: 6.5,
              borderRadius: 999,
              backgroundColor: MARK_BACKING,
            }}
          >
            {images.map((uri, i) => (
              <Dot key={`${i}:${uri}`} index={i} progress={progress} />
            ))}
          </View>
          <View
            style={{
              position: 'absolute',
              right: 10,
              borderRadius: 999,
              paddingHorizontal: 8,
              paddingVertical: 2,
              backgroundColor: MARK_BACKING,
            }}
          >
            {/* It sits on the photo, which does not grow with the text size: nor does it, much. */}
            <Text variant="labelXs" maxFontSizeMultiplier={1.3} style={{ color: palette.white }}>
              {`${front + 1}/${count}`}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** One dot: a white ring, filled by how nearly its photo is the one in front. */
function Dot({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const fill = useAnimatedStyle(() => ({ opacity: 1 - Math.min(Math.abs(progress.value - index), 1) }));
  return (
    <View
      style={{
        width: DOT,
        height: DOT,
        borderRadius: DOT / 2,
        borderWidth: 1.5,
        borderColor: palette.white,
      }}
    >
      <Animated.View style={[{ flex: 1, borderRadius: DOT / 2, backgroundColor: palette.white }, fill]} />
    </View>
  );
}

/**
 * One photo in the frame, whole, at its own shape held between the limits
 * (`cardPhotoBox`): filling the frame when it is the frame's shape (the first,
 * which made it), else as wide as the frame or as tall, in the middle, with
 * the card's colour around it. Its own shape is the one it is told or the one
 * it learns as it loads; until then it fills the frame, grey.
 *
 * A tap reports where the photo is drawn in the window and its own shape, so
 * the viewer can open by growing it from there to the whole photo.
 */
function Tile({
  uri,
  index,
  count,
  label,
  onOpen,
  blurred,
  shape: told,
  frame,
  placeholder,
  onShape,
  style,
}: {
  uri: string;
  index: number;
  count: number;
  label?: string;
  onOpen: CardPhotosProps['onOpen'];
  blurred: boolean;
  /** This photo's width ÷ height when it is already known. */
  shape: number | null;
  /** The frame's width ÷ height. */
  frame: number;
  placeholder: string | null;
  /** Told the photo's shape once it has loaded. */
  onShape?: (aspect: number) => void;
  style: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const drawn = useRef<View>(null);
  const [own, setOwn] = useState<number | null>(() => photoShape(uri));
  const shape = told ?? own;
  const box = cardPhotoBox(shape, frame);
  const open = () => {
    const from = (x: number, y: number, width: number, height: number) => {
      onOpen(index, { x, y, width, height, radius: 0, aspect: shape });
    };
    if (drawn.current) drawn.current.measureInWindow(from);
    else from(0, 0, 0, 0);
  };
  return (
    <Pressable
      onPress={open}
      accessibilityRole="imagebutton"
      accessibilityLabel={
        label ? (count > 1 ? `${label}, photo ${index + 1} of ${count}` : `${label}, photo`) : undefined
      }
      style={[style, { alignItems: 'center', justifyContent: 'center' }]}
    >
      <View
        ref={drawn}
        // Measured where it is on screen: it must not be flattened out of the view tree.
        collapsable={false}
        style={[
          box === null
            ? { width: '100%', height: '100%' }
            : box.fullWidth
              ? { width: '100%', aspectRatio: box.aspect }
              : { height: '100%', aspectRatio: box.aspect },
          { backgroundColor: theme.skeleton },
        ]}
      >
        <Image
          source={{ uri }}
          style={{ flex: 1 }}
          contentFit="cover"
          placeholder={placeholder ? { uri: placeholder } : undefined}
          placeholderContentFit="cover"
          transition={200}
          recyclingKey={uri}
          blurRadius={blurred ? 24 : undefined}
          onLoad={(e) => {
            const { width, height } = e.source;
            if (!(width > 0 && height > 0)) return;
            const loaded = width / height;
            rememberPhotoShape(uri, loaded);
            setOwn(loaded);
            onShape?.(loaded);
          }}
        />
      </View>
    </Pressable>
  );
}

/** Memoised: a feed redraws often, and a card's photos only change with the post. */
export const CardPhotos = memo(CardPhotosComponent);
