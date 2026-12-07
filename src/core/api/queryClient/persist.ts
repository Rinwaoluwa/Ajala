import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Query } from '@tanstack/react-query';

import { getInstalledAppVersion } from '@core/config/appVersion';
import { currentUpdateId } from '@core/updates/otaUpdates';

/**
 * The query cache, kept on the phone between launches, so a screen opened
 * offline (or before its request answers) draws what it showed last time
 * instead of "didn't load, try again". Each screen still refetches in the
 * background as usual; this only fills the gap until it answers.
 *
 * Kept for a day, written at most once a second, and thrown away whenever the
 * app's version or its over-the-air update changes, or the shape of what is
 * saved does (`buster`, `CACHE_SHAPE`): an old bundle's shapes must never feed
 * a new one. Signing out clears the cache, which clears this too. The query
 * client keeps unused answers as long (`gcTime`), or they would leave memory,
 * and so the saved copy, after ten minutes.
 *
 * Only finished, successful answers are saved, and not those that go stale on
 * their own: chat (its picture links last an hour, and typing is live) and the
 * create wizard's place lookups.
 */
export const QUERY_CACHE_MAX_AGE_MS = 24 * 60 * 60_000;

/**
 * Part of the `buster`, raised by hand when a saved answer changes shape in a
 * way its readers cannot do without (a list whose cards read a new field).
 *
 * For people, the app's version and its update already throw the saved copy
 * away. A build run from Metro has neither: its version and update stay put
 * while the code under it changes, so yesterday's shapes came back on launch
 * and a card that read a field they did not have took the screen down.
 *
 *   2 (24 Nov): a post in Explore's lists carries `images`.
 *   3 (24 Nov): a post in Explore's lists carries `price`; the feed's price is
 *     in the currency's smallest unit, with its `exponent`.
 *   4 (25 Nov): a post in the profile's lists (Saved, My posts, Going) carries
 *     `images`, `price`, `rsvpState` and `visibility`, for the Saved list's card.
 *   5 (25 Nov): a trip on the Trips tab carries `images` and `price`, for its card.
 *   6 (30 Nov): a trip carries `countryCode`, for its card's "Accra, GH".
 *   7 (30 Nov): a trip and a profile's post carry `formattedAddress`, for the card's area.
 *   8 (3 Dec): a post in every list carries `imageThumbUrl` and `imageAspect`, and Explore's
 *     and Trips' carry `fullImages`: the card's photo at its own shape, and the viewer.
 */
const CACHE_SHAPE = 8;

export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'ajala.query-cache.v1',
  throttleTime: 1000,
});

const NOT_SAVED: readonly (readonly string[])[] = [['chat'], ['createPost']];

export function shouldSaveQuery(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  if (query.state.status !== 'success') return false;
  const key = query.queryKey;
  return !NOT_SAVED.some((prefix) => prefix.every((part, i) => key[i] === part));
}

export const queryPersistOptions = {
  persister: queryPersister,
  maxAge: QUERY_CACHE_MAX_AGE_MS,
  buster: `${getInstalledAppVersion() ?? 'dev'}:${currentUpdateId() ?? 'embedded'}:${CACHE_SHAPE}`,
  dehydrateOptions: { shouldDehydrateQuery: shouldSaveQuery },
};
