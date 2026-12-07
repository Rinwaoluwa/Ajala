import { getClientLocationHeader } from '@core/location/deviceLocation';
import { fillCoverShapes } from '@core/media/photoShapes';
import { cityAt, endPlacesSession, placeDetails, searchCities } from '@core/places';

import type { FeedRepository } from '../../domain/repositories/FeedRepository';
import { createFeedApi, type FeedRequest } from '../datasources/remote/feedApi';
import { isApiError } from '@core/api/ApiError';
import { toFeedError, toFeedPage, toPostCard, toTravelCity, toTravelState } from '../mappers/feedMappers';

/** A search the caller cancelled: handed back as it is, so the query layer sees a cancel, not a failure. */
const isAbort = (e: unknown) => (e as { name?: unknown } | null)?.name === 'AbortError';

/** What the server says for a post this person cannot read: deleted, closed to them, or out of their area. */
const GONE: ReadonlySet<string> = new Set(['NOT_FOUND', 'FORBIDDEN', 'PAYMENT_REQUIRED']);

/**
 * `FeedRepository` over the API and the phone's place search. Every page sends
 * `X-Client-Location` when the phone can give it (spec §2.11), so the feed
 * follows the person and cards say how far away they are. A teleport outranks
 * the header on the server, so it is still sent while teleported: cards keep
 * their real distance from the phone.
 *
 * City search and place names come from `@core/places` (Google, or the demo's
 * own list): the API takes place ids but has no search of its own.
 *
 * Cache policy: none on the phone. The server caches cards for 10 minutes;
 * pull to refresh asks again from the first page. Teleport and coming home are
 * writes, never cached or queued: they either land or say why not.
 */
export function createFeedRepository(request: FeedRequest): FeedRepository {
  const api = createFeedApi(request);

  const guard = async <T>(run: () => Promise<T>, context?: 'teleport'): Promise<T> => {
    try {
      return await run();
    } catch (e) {
      if (isAbort(e)) throw e;
      throw toFeedError(e, context);
    }
  };

  return {
    getFeed: (filter, cursor, limit) =>
      guard(async () => {
        const page = toFeedPage(await api.getFeed(filter, cursor, limit, await getClientLocationHeader()));
        // A card's head is as tall as its first photo: known before the page is handed on, so
        // no card changes height once it is on screen.
        await fillCoverShapes(page.items);
        return page;
      }),
    getPost: (postId) =>
      guard(async () => {
        try {
          const post = toPostCard(await api.getPost(postId, await getClientLocationHeader()));
          await fillCoverShapes([post]);
          return post;
        } catch (e) {
          // Not this person's to read any more: an answer, not a failure.
          if (isApiError(e) && GONE.has(e.code)) return null;
          throw e;
        }
      }),
    getPostCommentCount: async (postId) => {
      try {
        const total = (await api.getPostCommentCount(postId)).total;
        return typeof total === 'number' && total >= 0 ? total : null;
      } catch {
        // A post without its count is still a post.
        return null;
      }
    },
    searchCities: (query, signal) =>
      guard(async () => (await searchCities(query, null, signal)).map(toTravelCity)),
    cityNameAt: (lat, lng) => guard(async () => (await cityAt(lat, lng))?.name ?? null),
    placeName: (placeId, signal) => guard(async () => (await placeDetails(placeId, signal)).name),
    endCitySearch: () => endPlacesSession(),
    teleport: (placeId) => guard(() => api.teleport({ placeId }), 'teleport'),
    returnHome: () => guard(() => api.returnHome()),
    getTravelState: () => guard(async () => toTravelState(await api.getTravelState())),
  };
}
