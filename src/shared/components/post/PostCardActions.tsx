import { TouchableOpacity, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useSavePost } from '@shared/hooks/useSavePost';
import { useTheme } from '@shared/hooks/useTheme';

import { RollingCount } from '../ui/RollingCount';
import { SvgIcon } from '../ui/SvgIcon';
import { Text } from '../ui/Text';
import { VectorIcon } from '../ui/VectorIcon';

/**
 * The foot of a post's list card (`PostListCard`'s `footer`, Home design, 24
 * Nov): Comment on the left, the bookmark on the right. The home feed's cards
 * and the Saved list's have it.
 *
 * Beside Comment, when the caller gives them (product, 30 Nov): Share (the
 * post's link, in the system's share sheet) and Message (a chat with whoever
 * posted it; not given on the reader's own post). Each is its glyph alone, in
 * a 44pt target: Share an arrow up out of a tray, Message a paper plane tilted
 * nose up (product, 5 Dec).
 *
 * Comment carries how many there are once that is known, and none at zero, as
 * the design shows none; a number that changes rolls to the new one. The
 * bookmark is the shared save (`useSavePost`): it fills at once, on every card
 * showing that post, and goes back if the server refuses. It pops as it fills
 * (still with Reduce Motion).
 *
 * The words are the caller's (`labels`), so each screen keeps its own.
 */
export type PostCardActionsLabels = {
  /** The button's word: "Comment". */
  comment: string;
  /** Read out once there are some: "3 comments". */
  comments: (count: number) => string;
  /** Read out for the bookmark, empty and filled. */
  save: string;
  saved: string;
  /** Read out for Share and Message, where the caller offers them. */
  share?: string;
  message?: string;
};

export type PostCardActionsProps = {
  postId: string;
  /** The server's `saved` from the card the caller drew. */
  saved: boolean;
  /** How many comments it has; null until known. */
  commentCount: number | null;
  onOpenComments: () => void;
  /** Share the post; the button is drawn when this is given. */
  onShare?: () => void;
  /** Message whoever posted it; the button is drawn when this is given. */
  onMessage?: () => void;
  labels: PostCardActionsLabels;
  /**
   * False where the post may not be saved (one locked to this reader: the
   * server refuses). It can still be unsaved: the bookmark shows while filled.
   */
  canSave?: boolean;
};

export function PostCardActions({
  postId,
  saved: savedAtFirst,
  commentCount,
  onOpenComments,
  onShare,
  onMessage,
  labels,
  canSave = true,
}: PostCardActionsProps) {
  const theme = useTheme();
  const { saved, toggle } = useSavePost(postId, savedAtFirst);
  const mark = usePop();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
      <TouchableOpacity
        activeOpacity={0.6}
        onPress={onOpenComments}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={commentCount ? labels.comments(commentCount) : labels.comment}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <VectorIcon name="comment" size={20} color={theme.foreground} />
        <Text variant="labelSm">{labels.comment}</Text>
        {/* No "0", as the design shows none; in place once known, so a first comment rolls in. */}
        {commentCount !== null ? (
          <RollingCount value={commentCount} hideZero variant="labelSm" color={theme.muted} />
        ) : null}
      </TouchableOpacity>
      {onShare ? (
        <TouchableOpacity
          activeOpacity={0.6}
          onPress={onShare}
          accessibilityRole="button"
          accessibilityLabel={labels.share}
          style={[GLYPH_BUTTON, { marginLeft: 8 }]}
        >
          <SvgIcon name="share" size={19} tint={theme.foreground} />
        </TouchableOpacity>
      ) : null}
      {onMessage ? (
        <TouchableOpacity
          activeOpacity={0.6}
          onPress={onMessage}
          accessibilityRole="button"
          accessibilityLabel={labels.message}
          style={[GLYPH_BUTTON, onShare ? null : { marginLeft: 8 }]}
        >
          <View style={MESSAGE_TILT}>
            <SvgIcon name="send" size={19} tint={theme.foreground} />
          </View>
        </TouchableOpacity>
      ) : null}
      <View style={{ flex: 1 }} />
      {canSave || saved ? (
        <TouchableOpacity
          activeOpacity={0.6}
          onPress={() => {
            mark.pop();
            toggle();
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={saved ? labels.saved : labels.save}
          accessibilityState={{ selected: saved }}
          style={{ minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' }}
        >
          <Animated.View style={mark.style}>
            <VectorIcon name="bookmark" size={20} color={saved ? theme.primary : theme.foreground} filled={saved} />
          </Animated.View>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** A glyph alone, in a target big enough for a thumb. */
const GLYPH_BUTTON = { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' } as const;

/**
 * Message is the send plane turned until its top edge lies flat, nose up and to
 * the right (product, 5 Dec, from a reference). Turned about its middle the
 * plane sits low in its box, so it is lifted back onto the row's centre line.
 */
const MESSAGE_TILT = { transform: [{ translateY: -2 }, { rotate: '-27deg' }] } as const;

/** A mark that answers its tap: up to 120% and back as it fills. Still with Reduce Motion. */
function usePop() {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const pop = () => {
    if (reduceMotion) return;
    scale.set(
      withSequence(
        withTiming(1.2, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 160, easing: Easing.inOut(Easing.quad) }),
      ),
    );
  };
  return { style, pop };
}
