import { useCallback } from 'react';

/**
 * When a tab's main list last scrolled.
 *
 * Work that should wait until nobody is scrolling reads it (`lastListScrollAt`):
 * drawing the next page ahead of a swipe to it must not land in the middle of
 * a scroll. A tab's main list reports its scrolling with `useReportListScroll`.
 *
 * It lives outside React, so a list reports without re-rendering anything.
 *
 * (Until 26 Nov the same reports also shrank the tab bar to one round button as
 * a list scrolled down. Product took that out: the bar stays as it is.)
 */

let scrolledAt = 0;

/** When a tab's main list last scrolled (milliseconds, as `Date.now()`; 0 if never). */
export const lastListScrollAt = () => scrolledAt;

/**
 * For a tab's main list: spread the result onto the `FlatList` or `ScrollView`.
 *
 *   <FlatList {...listScroll} … />
 */
export function useReportListScroll() {
  const onScroll = useCallback(() => {
    scrolledAt = Date.now();
  }, []);
  return { onScroll, scrollEventThrottle: 16 } as const;
}
