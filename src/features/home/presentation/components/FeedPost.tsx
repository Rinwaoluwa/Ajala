import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useCallback, useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import {
  CardPhotos,
  POST_CARD_INSET,
  JoinPill,
  PopoverMenu,
  PostCardActions,
  PostHost,
  PostListCard,
  Text,
  TextLink,
  type JoinPillLabels,
  type MediaFrame,
  type PopoverAction,
  type PostCardActionsLabels,
} from '@shared/components';
import { useTheme } from '@shared/hooks/useTheme';

import type { PostCard } from '../../domain/entities/Feed';
import { homeCopy } from '../copy';

/**
 * A post in the home feed (Home design, 24 Nov): a card nearly as wide as the
 * screen (product, 26 Nov), one under another with the page showing between them. It is the app's list card (`PostListCard`)
 * with everything the feed adds to it:
 *
 *   - **Photos** at its head when the post has any (`CardPhotos`): one at a
 *     time, each whole as Instagram shows it, in a frame the first one's own
 *     shape (3:4 upright to 1.91:1 wide), swiped between, with dots and a
 *     count. A tap opens that photo full screen, where it can be zoomed. A
 *     post with none is the same card without a head.
 *   - **Who posted it** (`PostHost`, product 30 Nov): their photo and name,
 *     opening their profile, with the type's tag straight after the name.
 *   - **The title and the price** when it has one. Not the
 *     host's words: the card is a quick look, and they are on the post.
 *   - **When and where, and Join** at the end of their line: the quick RSVP
 *     every card has (`JoinPill`). It fills at once, says Going / Requested /
 *     Waitlisted after, and asks before leaving.
 *   - **Comment, Share, Message and Save** under a hairline
 *     (`PostCardActions`). Comment opens the post at its comments and carries
 *     their number once there are any (the real one, read from the comments
 *     endpoint: cards don't carry it, request B11). Share hands the post's link
 *     to the system's share sheet. Message opens a chat with whoever posted it,
 *     and is not on the reader's own post. Save is the bookmark.
 *   - **⋯** at the top right, level with the host: hide the post, copy its
 *     link, report it. The design draws no menu; these have nowhere else to
 *     live, so it is kept, small.
 *
 * The card does not say how far away the post is: that is on the post's page.
 *
 * Tapping the card anywhere else opens the post (`onOpen`).
 *
 * Motion: the card dips a little under a press; Join answers the touch with the
 * jelly press every pill has; the bookmark pops as it fills; a comment count
 * that changes rolls to its new number. Nothing moves by itself.
 */
export type FeedPostProps = {
  post: PostCard;
  /** The reader's own post: no Join, and nothing to hide or report. */
  mine: boolean;
  onOpen: () => void;
  /** Asked before the first quick RSVP; resolve true to go ahead. */
  onBeforeRsvp: () => Promise<boolean>;
  onOpenPhoto: (post: PostCard, index: number, from: MediaFrame) => void;
  /** How many comments it has; null until known. */
  commentCount: number | null;
  /** The comment button: the post, opened at its comments. */
  onOpenComments: (post: PostCard) => void;
  /** Whoever posted it, tapped: their profile. */
  onOpenHost: (post: PostCard) => void;
  onShare: (post: PostCard) => void;
  /** A chat with whoever posted it. */
  onMessage: (post: PostCard) => void;
  onHide: (post: PostCard) => void;
  onCopyLink: (post: PostCard) => void;
  onReport: (post: PostCard) => void;
};

/** Between one card and the next, and under the pills. */
const CARD_GAP = 16;

function FeedPostComponent({
  post,
  mine,
  onOpen,
  onBeforeRsvp,
  onOpenPhoto,
  commentCount,
  onOpenComments,
  onOpenHost,
  onShare,
  onMessage,
  onHide,
  onCopyLink,
  onReport,
}: FeedPostProps) {
  const theme = useTheme();
  const { width: screen } = useWindowDimensions();
  const copy = homeCopy.post;
  const photos = useMemo(() => post.images.map((p) => p.card), [post.images]);
  const openPhoto = useCallback(
    (index: number, from: MediaFrame) => onOpenPhoto(post, index, from),
    [onOpenPhoto, post],
  );

  const menu: PopoverAction[] = useMemo(
    () => [
      ...(mine ? [] : [{ label: copy.menu.hide, hint: copy.menu.hideHint, onPress: () => onHide(post) }]),
      { label: copy.menu.copy, hint: copy.menu.copyHint, onPress: () => onCopyLink(post) },
      ...(mine
        ? []
        : [{ label: copy.menu.report, hint: copy.menu.reportHint, destructive: true, onPress: () => onReport(post) }]),
    ],
    [mine, copy, post, onHide, onCopyLink, onReport],
  );

  return (
    <PostListCard
      type={post.type}
      typeLabel={homeCopy.postType[post.type]}
      title={post.title}
      price={post.price}
      startAt={post.startAt}
      placeName={post.placeName}
      localityLabel={post.localityLabel}
      onPress={onOpen}
      style={{ marginHorizontal: POST_CARD_INSET, marginTop: CARD_GAP }}
      host={
        <PostHost
          name={post.host.name}
          avatarUrl={post.host.avatarUrl}
          verified={post.host.verified}
          onPress={() => onOpenHost(post)}
          accessibilityLabel={copy.postedBy(post.host.name)}
        />
      }
      photos={
        photos.length > 0 ? (
          <CardPhotos
            images={photos}
            aspect={post.imageAspect}
            placeholder={post.imageThumbUrl}
            // The card is the screen less its small margins and its own hairline each side.
            width={screen - POST_CARD_INSET * 2 - 2}
            onOpen={openPhoto}
            label={copy.photos(post.title)}
          />
        ) : null
      }
      corner={
        <PopoverMenu actions={menu} accessibilityLabel={copy.more}>
          <View style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="ellipsis-horizontal" size={18} color={theme.muted} />
          </View>
        </PopoverMenu>
      }
      action={
        <JoinPill
          postId={post.id}
          rsvpState={post.rsvpState}
          privatePost={post.visibility === 'private'}
          mine={mine}
          onBeforeRsvp={onBeforeRsvp}
          labels={JOIN_LABELS}
        />
      }
      footer={
        <PostCardActions
          postId={post.id}
          saved={post.saved}
          commentCount={commentCount}
          onOpenComments={() => onOpenComments(post)}
          onShare={() => onShare(post)}
          // Nobody messages themselves.
          onMessage={mine ? undefined : () => onMessage(post)}
          labels={mine ? ACTION_LABELS : { ...ACTION_LABELS, message: copy.message(post.host.name) }}
        />
      }
    />
  );
}

/** Memoised with stable handlers, so a change elsewhere on Home redraws no post but the one it touches. */
export const FeedPost = memo(FeedPostComponent);

/** The card's Join, in the feed's own words: a private post says Request. */
const JOIN_LABELS: JoinPillLabels = {
  join: homeCopy.post.join,
  request: homeCopy.post.request,
  going: homeCopy.post.going,
  requested: homeCopy.post.requested,
  waitlisted: homeCopy.post.waitlisted,
  hosting: homeCopy.post.hosting,
  leaveTitle: homeCopy.post.leaveTitle,
  leaveBody: homeCopy.post.leaveBody,
  stay: homeCopy.post.stay,
  leave: homeCopy.post.leave,
};

/** The card's foot, in the feed's words. */
const ACTION_LABELS: PostCardActionsLabels = {
  comment: homeCopy.post.commentLabel,
  comments: homeCopy.post.comments,
  save: homeCopy.post.save,
  saved: homeCopy.post.saved,
  share: homeCopy.post.share,
};

/**
 * What a post hidden a moment ago leaves in its place: one line and Undo, in a
 * card's place among the cards, so a slip is put right where it happened. Gone
 * the next time the feed loads.
 */
export function HiddenPostRow({ onUndo }: { onUndo: () => void }) {
  const theme = useTheme();
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      style={{
        // In a card's place, so set in as a card is.
        marginHorizontal: POST_CARD_INSET,
        marginTop: CARD_GAP,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: theme.border,
        paddingHorizontal: 16,
        paddingVertical: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <Text variant="bodySm" tone="muted" accessibilityLiveRegion="polite">
        {homeCopy.post.hidden}
      </Text>
      <TextLink label={homeCopy.post.undo} onPress={onUndo} />
    </Animated.View>
  );
}
