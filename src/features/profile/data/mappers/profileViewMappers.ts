import type { ActivityPage, ProfileActivity, PublicProfile } from '../../domain/entities/PublicProfile';
import type { ActivityCardDto, ActivityPageDto, PublicProfileDto } from '../dto/profileViewDtos';
import { toInterest, toPlaceRef, toPlaceRefs, toTravelStyles } from './profileMappers';

export function toPublicProfile(dto: PublicProfileDto): PublicProfile {
  return {
    id: dto.id,
    handle: dto.handle ?? null,
    displayName: dto.displayName,
    avatarUrl: dto.avatarUrl ?? null,
    gender: dto.gender ?? null,
    homePlace: dto.homePlace ? toPlaceRef(dto.homePlace) : null,
    interests: (dto.interests ?? []).map(toInterest),
    about: {
      bio: dto.bio ?? null,
      pronouns: typeof dto.extras?.pronouns === 'string' ? dto.extras.pronouns : null,
      tagline: typeof dto.extras?.tagline === 'string' ? dto.extras.tagline : null,
      socialLinks: {
        instagram: dto.extras?.socialLinks?.instagram ?? null,
        tiktok: dto.extras?.socialLinks?.tiktok ?? null,
        website: dto.extras?.socialLinks?.website ?? null,
      },
      photos: [...(dto.photos ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((p) => ({ id: p.id, url: p.url, thumbUrl: p.thumbUrl })),
      verified: dto.verified ?? false,
    },
    languages: Array.isArray(dto.extras?.languages) ? [...dto.extras.languages] : [],
    travelStyles: toTravelStyles(dto.extras),
    favouriteDestinations: toPlaceRefs(dto.favouriteDestinations),
    openToMeetToday: dto.openToMeetToday ?? false,
    sharePlans: dto.sharePlans ?? false,
    memberSince: dto.memberSince,
    blockedByMe: dto.blockedByMe ?? false,
  };
}

export function toActivity(dto: ActivityCardDto): ProfileActivity {
  return {
    id: dto.id,
    type: dto.type,
    title: dto.title,
    imageUrl: dto.images?.[0]?.cardUrl ?? null,
    imageThumbUrl: (dto.images ?? []).find((i) => i.cardUrl)?.thumbUrl || null,
    // Read from the smallest copy by the repository, for the lists whose cards show the photo whole.
    imageAspect: null,
    images: (dto.images ?? [])
      .filter((i) => i.cardUrl)
      .map((i) => ({ card: i.cardUrl, full: i.fullUrl || i.cardUrl })),
    startAt: dto.startAt ?? null,
    placeName: dto.placeName ?? null,
    locality: dto.localityLabel?.trim()
      ? { label: dto.localityLabel.trim(), countryCode: dto.countryCode ?? null }
      : null,
    formattedAddress: dto.formattedAddress ?? null,
    // A Plan carries no money (the API refuses it).
    price:
      dto.type !== 'plan' && dto.price
        ? { amountCents: dto.price.amountCents, currency: dto.price.currency, exponent: dto.price.exponent }
        : null,
    rsvpState: dto.rsvpState ?? 'none',
    visibility: dto.visibility === 'private' ? 'private' : 'open',
    goingCount: dto.goingCount ?? 0,
    capacity: dto.capacity ?? null,
    interests: (dto.interests ?? []).map(toInterest),
    photoCount: dto.images?.length ?? 0,
    host: {
      id: dto.host?.id ?? '',
      name: dto.host?.displayName ?? '',
      avatarUrl: dto.host?.avatarUrl ?? null,
    },
    distanceKm: dto.distanceKm ?? null,
    saved: dto.saved ?? false,
    // `locked` with no reason predates MOB-077, when only Plans locked.
    // A Plan is locked as a Plan wherever it is: it never reads "outside your area".
    lockReason: dto.locked ? (dto.type !== 'plan' && dto.lockReason === 'distance' ? 'distance' : 'plan') : null,
  };
}

export const toActivityPage = (dto: ActivityPageDto): ActivityPage => ({
  items: (dto.items ?? []).map(toActivity),
  nextCursor: dto.nextCursor ?? null,
});
