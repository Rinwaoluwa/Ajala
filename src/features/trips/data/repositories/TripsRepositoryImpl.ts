import { fillCoverShapes } from '@core/media/photoShapes';

import type { TripsPage } from '../../domain/entities/Trip';
import type { TripsRepository } from '../../domain/repositories/TripsRepository';
import { createTripsApi, type TripsRequest } from '../datasources/remote/tripsApi';
import { toTripFaces, toTripsError, toTripsPage } from '../mappers/tripsMappers';

/**
 * A page with each card's first photo measured: a card's head is as tall as that photo, known
 * before the page is handed on, so no card changes height once it is on screen.
 */
async function shaped(page: TripsPage): Promise<TripsPage> {
  await fillCoverShapes(page.items);
  return page;
}

/** `TripsRepository` over the API. Nothing is cached here; the screen's queries cache. */
export function createTripsRepository(request: TripsRequest): TripsRepository {
  const api = createTripsApi(request);
  return {
    async listHosted(cursor, limit) {
      try {
        return await shaped(toTripsPage(await api.listMyPosts('published', cursor, limit), 'hosting'));
      } catch (e) {
        throw toTripsError(e);
      }
    },
    async listRsvps(state, cursor, limit) {
      try {
        return await shaped(toTripsPage(await api.listRsvps(state, cursor, limit), state));
      } catch (e) {
        throw toTripsError(e);
      }
    },
    async listAttended(cursor, limit) {
      try {
        return await shaped(toTripsPage(await api.listAttended(cursor, limit), 'attended'));
      } catch (e) {
        throw toTripsError(e);
      }
    },
    async listGoingFaces(postId, limit) {
      try {
        return toTripFaces(await api.listGoing(postId, limit));
      } catch (e) {
        throw toTripsError(e);
      }
    },
  };
}
