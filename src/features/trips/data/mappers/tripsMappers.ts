import { isApiError } from '@core/api/ApiError';

import type { TripCard, TripFace, TripRole, TripsPage } from '../../domain/entities/Trip';
import { TripsError } from '../../domain/entities/TripsError';
import type { AttendeeDto, MyPostDto, PageDto, PostCardDto } from '../dto/tripsDtos';

/** `role` comes from the list the card was read from (see `TripRole`). */
export function toTripCard(dto: PostCardDto | MyPostDto, role: TripRole): TripCard {
  // The photos the card shows: those with a card-size copy.
  const shown = (dto.images ?? []).filter((image) => image?.cardUrl);
  return {
    id: dto.id,
    type: dto.type,
    title: dto.title,
    imageUrl: dto.images?.[0]?.cardUrl ?? null,
    imageThumbUrl: shown[0]?.thumbUrl || null,
    // Read from the smallest copy by the repository (`fillCoverShapes`).
    imageAspect: null,
    images: shown.map((image) => image.cardUrl),
    fullImages: shown.map((image) => image.fullUrl || image.cardUrl),
    // A Plan carries no money (the API refuses it).
    price:
      dto.type !== 'plan' && dto.price
        ? { amountCents: dto.price.amountCents, currency: dto.price.currency, exponent: dto.price.exponent }
        : null,
    startAt: dto.startAt ?? null,
    endAt: dto.endAt ?? null,
    recurrence: dto.recurrence?.frequency ?? null,
    placeName: dto.placeName ?? null,
    localityLabel: dto.localityLabel ?? '',
    countryCode: dto.countryCode ?? null,
    formattedAddress: dto.formattedAddress ?? null,
    goingCount: dto.goingCount ?? 0,
    // Only my own posts carry a status; every other list holds live posts.
    status: 'status' in dto && dto.status ? dto.status : 'published',
    role,
  };
}

export const toTripsPage = (dto: PageDto<PostCardDto | MyPostDto>, role: TripRole): TripsPage => ({
  items: (dto.items ?? []).map((item) => toTripCard(item, role)),
  nextCursor: dto.nextCursor ?? null,
});

/** The people going, as faces for a card; a row with no person in it is left out. */
export const toTripFaces = (dto: PageDto<AttendeeDto>): TripFace[] =>
  (dto.items ?? []).flatMap((a) =>
    a.user?.id ? [{ id: a.user.id, name: a.user.displayName ?? '', avatarUrl: a.user.avatarUrl ?? null }] : [],
  );

/** By the API's code (spec §5), never its message. */
export function toTripsError(e: unknown): TripsError {
  if (e instanceof TripsError) return e;
  if (isApiError(e)) {
    if (e.code === 'NETWORK' || e.code === 'TIMEOUT') return new TripsError('network', e.message);
    if (e.code === 'UNAUTHORIZED') return new TripsError('sessionExpired', e.message);
    return new TripsError('unknown', e.message);
  }
  const code = (e as { code?: unknown } | null)?.code;
  return new TripsError(code === 'sessionExpired' ? 'sessionExpired' : 'unknown');
}
