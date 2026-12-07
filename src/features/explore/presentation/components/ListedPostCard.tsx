import { memo } from 'react';
import { useWindowDimensions } from 'react-native';

import { CardPhotos, JoinPill, PostListCard, type MediaFrame } from '@shared/components';
import { SCREEN_GUTTER } from '@shared/theme';

import type { ListedPost } from '../../domain/entities/Explore';
import { exploreCopy, typeLabels } from '../copy';

/**
 * A post in the Explore list (search results and Meetups Near You): the app's
 * list card (`PostListCard`), the one the home feed's posts are, so a post
 * looks the same in both places. Its photos at the head when it has any, each
 * whole in a frame the first one's own shape (3:4 upright to 1.91:1 wide), the
 * type's tag, the title, the price when it has one, when and where, and Join.
 * A quick look: the host's words are on the post.
 *
 * What it leaves off the feed's card:
 *   - The foot (Comment and Save): the list is for finding something to go to,
 *     and both are a tap away on the post.
 *   - The menu: there is nothing to hide in a list that was asked for.
 *
 * A photo opens full screen, where it can be zoomed, as it does on Home
 * (product, 3 Dec; it opened the post before). The rest of the card opens the
 * post.
 *
 * Join is the quick RSVP every card has (`JoinPill`), in Explore's words: a
 * private post says Join too.
 */
function ListedPostCardComponent({
  post,
  mine,
  onPress,
  onOpenPhoto,
  onBeforeRsvp,
}: {
  post: ListedPost;
  /** The reader's own post: it says Hosting, never Join. */
  mine: boolean;
  onPress: () => void;
  /** A photo tapped: which one, and where it is drawn, for the viewer to grow it from. */
  onOpenPhoto: (post: ListedPost, index: number, from: MediaFrame) => void;
  /** Asked before a first RSVP; resolve true to go ahead. */
  onBeforeRsvp: () => Promise<boolean>;
}) {
  const { width: screen } = useWindowDimensions();
  return (
    <PostListCard
      type={post.type}
      typeLabel={typeLabels[post.type]}
      title={post.title}
      price={post.price}
      startAt={post.startAt}
      placeName={post.placeName}
      localityLabel={post.localityLabel}
      onPress={onPress}
      photos={
        post.images.length > 0 ? (
          <CardPhotos
            images={post.images}
            aspect={post.imageAspect}
            placeholder={post.imageThumbUrl}
            // The list is the screen less its margins, and the card its own hairline each side.
            width={screen - SCREEN_GUTTER * 2 - 2}
            onOpen={(index, from) => onOpenPhoto(post, index, from)}
            label={post.title}
          />
        ) : null
      }
      action={
        <JoinPill
          postId={post.id}
          rsvpState={post.rsvpState}
          privatePost={post.visibility === 'private'}
          mine={mine}
          onBeforeRsvp={onBeforeRsvp}
          labels={exploreCopy.join}
        />
      }
    />
  );
}

/** Memoised: a long list redraws only the card that changed. */
export const ListedPostCard = memo(ListedPostCardComponent);
