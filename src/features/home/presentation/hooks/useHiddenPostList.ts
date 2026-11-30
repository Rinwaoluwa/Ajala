import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { feedKeys } from '../state/feedQueries';
import { useHomeUseCases } from '../state/useHomeUseCases';
import { useDevicePostList } from './useDevicePostList';
import { useTravelState } from './useTravelState';

/**
 * The posts this account hid from its feed, for Settings' Hidden posts: the
 * same list Home reads (`useHiddenPosts`, kept on this phone), newest first.
 * `unhide` takes one out, and Home shows the post again at once.
 *
 * `count` is null until the account is known, so a row can leave its number
 * out rather than say 0.
 */
export function useHiddenPostList() {
  const { hiddenPosts } = useHomeUseCases();
  // The same account id Home keys the list by.
  const userId = useTravelState()?.viewerId ?? null;
  const { ids, change } = useDevicePostList(hiddenPosts, feedKeys.hiddenPosts(userId ?? ''), userId);
  const unhide = useCallback(
    (postId: string) => change((now) => now.filter((id) => id !== postId)),
    [change],
  );
  return useMemo(
    () => ({
      /** Newest first: the list is kept in the order posts were hidden. */
      ids: [...ids].reverse(),
      count: userId === null ? null : ids.length,
      unhide,
    }),
    [ids, userId, unhide],
  );
}

/**
 * One hidden post as a card (`GET /posts/:id`): the list on the phone holds
 * only ids. `gone` when this person can no longer read it (deleted, closed to
 * them, outside their area); `failed` when it could not be asked for.
 */
export function useHiddenPost(postId: string) {
  const { loadPost } = useHomeUseCases();
  const query = useQuery({
    queryKey: feedKeys.hiddenPost(postId),
    queryFn: () => loadPost(postId),
    staleTime: 5 * 60_000,
  });
  return {
    post: query.data ?? null,
    loading: query.isPending,
    gone: query.data === null,
    failed: query.isError,
    retry: () => void query.refetch(),
  };
}
