import { describe, expect, it, jest } from '@jest/globals';

import { ApiError } from '@core/api/ApiError';

import { createProfileViewRepository } from '../repositories/ProfileViewRepositoryImpl';

jest.mock('@core/location/deviceLocation', () => ({
  getClientLocationHeader: async () => ({ 'X-Client-Location': '6.453,3.396' }),
}));

// A photo's shape is read from the photo itself, on the phone: faked, as three wide to two tall.
jest.mock('@core/media/photoShapes', () => ({
  fillCoverShapes: async (items: { imageThumbUrl: string | null; imageAspect: number | null }[]) => {
    for (const item of items) if (item.imageThumbUrl) item.imageAspect = 1.5;
  },
}));

type Call = {
  method: string;
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
};

function fake(answer: (call: Call) => unknown) {
  const calls: Call[] = [];
  const request = async <T>(call: Call): Promise<T> => {
    calls.push(call);
    const result = answer(call);
    if (result instanceof Error) throw result;
    return result as T;
  };
  return { repo: createProfileViewRepository(request), calls };
}

const PERSON = {
  id: 'u1',
  handle: 'liamexplores',
  displayName: 'Liam T.',
  avatarUrl: null,
  bio: 'Architect by day',
  photos: [
    { id: 'p2', url: 'u2', thumbUrl: 't2', position: 1 },
    { id: 'p1', url: 'u1', thumbUrl: 't1', position: 0 },
  ],
  gender: null,
  homePlace: { placeId: 'ChIJ-bcn', countryCode: 'ES', label: 'Barcelona, Spain' },
  // Always null while trips are parked (spec §2.8); the app does not read it.
  visiting: null,
  verified: true,
  interests: [{ id: 'i', slug: 'surfing', name: 'Surfing', emoji: null }],
  extras: { pronouns: 'he/him', travelStyles: ['surfing', 'city_break'] },
  favouriteDestinations: [{ placeId: 'ChIJ-lis', countryCode: 'PT', label: 'Lisbon, Portugal' }],
  openToMeetToday: true,
  sharePlans: true,
  memberSince: '2025-01-01T00:00:00Z',
  blockedByMe: false,
};

const CARD = {
  id: 'p',
  type: 'plan',
  title: 'A weekend in Barcelona',
  images: [{ thumbUrl: 't', cardUrl: 'card.jpg', fullUrl: 'f' }],
  startAt: '2026-10-24T10:00:00+02:00',
  placeName: 'El Born',
  localityLabel: 'Barcelona, Spain',
  countryCode: 'ES',
  capacity: 10,
  goingCount: 3,
  saved: true,
  host: { id: 'u1', displayName: 'Liam T.', avatarUrl: null, verified: true },
  interests: null,
  distanceKm: 1.2,
};

describe('ProfileViewRepository over the API', () => {
  it('reads a person, photos in their order', async () => {
    const { repo, calls } = fake(() => PERSON);
    const person = await repo.getPerson('u1');
    expect(calls[0]).toMatchObject({ method: 'GET', path: '/api/v1/users/u1' });
    expect(person).toMatchObject({ displayName: 'Liam T.', about: { pronouns: 'he/him', verified: true } });
    expect(person.about.photos.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(person).toMatchObject({
      travelStyles: ['surfing', 'city_break'],
      homePlace: { placeId: 'ChIJ-bcn', name: 'Barcelona', label: 'Barcelona, Spain' },
      favouriteDestinations: [{ placeId: 'ChIJ-lis', name: 'Lisbon', label: 'Lisbon, Portugal' }],
      openToMeetToday: true,
      sharePlans: true,
    });
    expect(person).not.toHaveProperty('visiting');
  });

  it('pages saved posts by type, and their plans', async () => {
    const { repo, calls } = fake(() => ({ items: [CARD], nextCursor: null }));
    const saved = await repo.getMySaved('event', null, 20);
    await repo.getPersonPlans('u1', null, 20);
    expect(calls.map((c) => c.path)).toEqual([
      '/api/v1/me/saved?type=event&limit=20',
      '/api/v1/users/u1/plans?limit=20',
    ]);
    expect(saved.items[0]).toMatchObject({
      saved: true,
      host: { name: 'Liam T.' },
      distanceKm: 1.2,
    });
  });

  it("reads what a saved post's card shows: every photo, the price, and how the reader stands", async () => {
    const { repo } = fake(() => ({
      items: [
        {
          ...CARD,
          type: 'event',
          images: [
            { thumbUrl: 't1', cardUrl: 'one.jpg', fullUrl: 'one-full.jpg' },
            { thumbUrl: 't2', cardUrl: 'two.jpg', fullUrl: '' },
          ],
          price: { amountCents: 500000, currency: 'NGN', exponent: 2 },
          rsvpState: 'going',
          visibility: 'private',
        },
        // An older answer without them, and a Plan (which carries no money).
        { ...CARD, images: null },
        { ...CARD, price: { amountCents: 500000, currency: 'NGN', exponent: 2 } },
      ],
      nextCursor: null,
    }));
    const items = (await repo.getMySaved('all', null, 20)).items;
    expect(items[0]).toMatchObject({
      images: [
        { card: 'one.jpg', full: 'one-full.jpg' },
        { card: 'two.jpg', full: 'two.jpg' },
      ],
      // For the card's head: the first photo's smallest copy, and the shape read from it.
      imageThumbUrl: 't1',
      imageAspect: 1.5,
      price: { amountCents: 500000, currency: 'NGN', exponent: 2 },
      rsvpState: 'going',
      visibility: 'private',
    });
    expect(items[1]).toMatchObject({
      images: [],
      imageThumbUrl: null,
      imageAspect: null,
      price: null,
      rsvpState: 'none',
      visibility: 'open',
    });
    expect(items[2]?.price).toBeNull();
  });

  it("reads a card's place from localityLabel, and keeps a card with none", async () => {
    const { repo } = fake(() => ({
      items: [CARD, { ...CARD, localityLabel: null, countryCode: null }],
      nextCursor: null,
    }));
    const items = (await repo.getMyAttended(null, 20)).items;
    expect(items[0]?.locality).toEqual({ label: 'Barcelona, Spain', countryCode: 'ES' });
    expect(items[1]?.locality).toBeNull();
  });

  it('pages their posts with the location header', async () => {
    const { repo, calls } = fake(() => ({ items: [CARD], nextCursor: '20' }));
    const page = await repo.getPersonPosts('u1', null, 20);
    expect(calls[0]?.path).toBe('/api/v1/users/u1/posts?limit=20');
    expect(calls[0]?.headers).toEqual({ 'X-Client-Location': '6.453,3.396' });
    expect(page.items[0]).toMatchObject({
      title: 'A weekend in Barcelona',
      imageUrl: 'card.jpg',
      // Only the Saved list's cards show a photo whole: no other list waits to measure one.
      imageAspect: null,
      photoCount: 1,
    });
    expect(page.nextCursor).toBe('20');
  });

  it('says a hidden profile is not available, and a second report is already open', async () => {
    const notFound = await fake(() => new ApiError({ code: 'NOT_FOUND', message: 'x', status: 404 }))
      .repo.getPerson('u9')
      .catch((e: unknown) => e);
    expect(notFound).toMatchObject({ code: 'notFound' });

    const twice = await fake(() => new ApiError({ code: 'CONFLICT', message: 'x', status: 409 }))
      .repo.report('u1', 'spam', null)
      .catch((e: unknown) => e);
    expect(twice).toMatchObject({ code: 'alreadyReported' });
  });

  it('blocks, unblocks and reports with the documented calls', async () => {
    const { repo, calls } = fake(() => undefined);
    await repo.block('u1');
    await repo.unblock('u1');
    await repo.report('u1', 'other', 'Asked for money');
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST /api/v1/users/u1/block',
      'DELETE /api/v1/users/u1/block',
      'POST /api/v1/users/u1/report',
    ]);
    expect(calls[2]?.body).toEqual({ reason: 'other', details: 'Asked for money' });
  });
});
