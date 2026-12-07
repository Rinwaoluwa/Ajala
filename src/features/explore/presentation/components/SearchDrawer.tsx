import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { PhotoViewer, type MediaFrame } from '@shared/components';

import type { ListedPost, PostType } from '../../domain/entities/Explore';
import { exploreCopy } from '../copy';
import { useMe } from '../hooks/useMe';
import { useRsvpGate } from '../hooks/useRsvpGate';
import type { useSearchPosts } from '../hooks/useSearchPosts';
import { Results } from './ExploreListSheet';
import { MapDrawer, type MapDrawerHandle } from './MapDrawer';
import { RsvpNoticeDialog } from './RsvpNoticeDialog';

/**
 * What a search from the map's field found, listed in the drawer over the foot
 * of the map (`MapDrawer`), under the pins the same search put on the map.
 *
 * The list is the Explore list's own (`Results`): the same cards, "Show more"
 * at the end, and the same words when nothing is found or the search fails,
 * where "Clear search" ends the search. The words searched for are not
 * repeated here: they are in the field over the map, which stays in view
 * however far up the drawer is.
 *
 * Its head counts what was found ("3 activities"; "20+ activities" while there
 * are more pages to ask for).
 *
 * `shown` is the result whose pin was tapped on the map: its card is brought to
 * the top of the drawer, which is how a pin says which result it is. `tap`
 * changes with every tap, so tapping the same pin again brings it back.
 *
 * Join's "Before you RSVP" notice and the viewer a photo opens in are drawn
 * here, for the cards in this list.
 *
 * Whether it is up is its own to know, and the screen tells it by its handle
 * (`bringUp`, `close`) rather than by a prop. It is brought up while the map's
 * camera is still flying, and the camera is flown from JavaScript, a frame at a
 * time: a prop would mean drawing the whole screen again at that moment, which
 * held the flight still for the length of it (measured). Told this way, only
 * the drawer's own shell is drawn again; the list in it is left as it is
 * (`Results` is memoised, and nothing it is given changes).
 */
export type SearchDrawerHandle = {
  /** Brings it up, half way. */
  bringUp: () => void;
  /** Sends it down. `onClosed` follows when it has gone. */
  close: () => void;
};

export function SearchDrawer({
  ref,
  words,
  search,
  inFront,
  rest,
  shown,
  onDismiss,
  onClosed,
  footCover,
  onOpenPost,
}: {
  ref?: Ref<SearchDrawerHandle>;
  /** The words searched for. */
  words: string;
  /** Their search, already answered. */
  search: ReturnType<typeof useSearchPosts>;
  inFront: boolean;
  /** How much of the screen the drawer shows at rest, in points. */
  rest: number;
  shown: { id: string; tap: number } | null;
  /** Asked to go, which ends the search. */
  onDismiss: () => void;
  onClosed: () => void;
  /** Kept at how far up from the foot of the screen the drawer reaches: the tab bar gives way by it. */
  footCover?: SharedValue<number>;
  onOpenPost: (id: string, type: PostType) => void;
}) {
  const copy = exploreCopy.results;
  const [up, setUp] = useState(false);
  useImperativeHandle(ref, () => ({ bringUp: () => setUp(true), close: () => setUp(false) }), []);
  // For the cards' Join: whose posts are the reader's own, and the notice before a first RSVP.
  const myId = useMe().data?.id ?? null;
  const gate = useRsvpGate();
  // One viewer for the whole list: the tapped photo, and where it is drawn, to grow from.
  const [viewing, setViewing] = useState<{ post: ListedPost; index: number; from: MediaFrame } | null>(null);
  const openPhoto = useCallback(
    (post: ListedPost, index: number, from: MediaFrame) => setViewing({ post, index, from }),
    [],
  );

  const drawer = useRef<MapDrawerHandle>(null);
  // How far down the list each card is, as it was last laid out.
  const tops = useRef(new Map<string, number>());
  const cardLaidOut = useCallback((id: string, top: number) => {
    tops.current.set(id, top);
  }, []);
  useEffect(() => {
    if (!shown) return;
    const top = tops.current.get(shown.id);
    if (top !== undefined) drawer.current?.scrollTo(top);
  }, [shown]);

  const count = search.items.length;
  return (
    <>
      <MapDrawer
        ref={drawer}
        isPresented={up}
        inFront={inFront}
        title={count > 0 ? copy.found(count, search.hasMore) : copy.title}
        rest={rest}
        onDismiss={onDismiss}
        onClosed={onClosed}
        footCover={footCover}
        labels={{ close: copy.close, expand: copy.expand, collapse: copy.collapse }}
      >
        <Results
          words={words}
          search={search}
          myId={myId}
          onBeforeRsvp={gate.beforeRsvp}
          onOpen={onOpenPost}
          onOpenPhoto={openPhoto}
          onClear={onDismiss}
          onCardLayout={cardLaidOut}
        />
      </MapDrawer>
      <RsvpNoticeDialog {...gate.dialog} />
      <PhotoViewer
        isPresented={viewing !== null}
        images={viewing?.post.fullImages ?? []}
        previews={viewing?.post.images}
        initialIndex={viewing?.index ?? 0}
        origin={viewing?.from ?? null}
        label={viewing?.post.title}
        onDismiss={() => setViewing(null)}
      />
    </>
  );
}
