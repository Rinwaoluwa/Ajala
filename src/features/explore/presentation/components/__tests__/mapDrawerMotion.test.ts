import { describe, expect, it } from '@jest/globals';

import { DRAWER_THROW, drawerLanding, drawerOffset, drawerPlaces } from '../mapDrawerMotion';

// An iPhone 17: the drawer is 736 points tall all the way up, and rests showing 437 of them.
const PLACES = drawerPlaces(736, 437);

describe('drawerPlaces', () => {
  it('rests with its share of the screen showing, and closes clear of its shadow', () => {
    expect(PLACES).toEqual({ half: 299, closed: 760 });
  });

  it('is all the way up at rest on a screen too short for half', () => {
    expect(drawerPlaces(300, 437).half).toBe(0);
  });
});

describe('drawerLanding', () => {
  const still = 0;

  it('goes to the place it is nearest when let go at rest', () => {
    expect(drawerLanding(40, still, PLACES)).toBe('full');
    expect(drawerLanding(200, still, PLACES)).toBe('half');
    expect(drawerLanding(299, still, PLACES)).toBe('half');
    expect(drawerLanding(380, still, PLACES)).toBe('half');
  });

  it('closes only after a real pull down from half way', () => {
    // 40% of the way from half way to gone.
    expect(drawerLanding(299 + 184, still, PLACES)).toBe('half');
    expect(drawerLanding(299 + 190, still, PLACES)).toBe('closed');
  });

  it('goes the way it is thrown, one place at a time', () => {
    // Thrown up from just above the foot: to half way. From half way: all the way up.
    expect(drawerLanding(700, -DRAWER_THROW, PLACES)).toBe('half');
    expect(drawerLanding(299, -DRAWER_THROW, PLACES)).toBe('full');
    expect(drawerLanding(280, -DRAWER_THROW, PLACES)).toBe('full');
    // Thrown down from all the way up: it stops half way. From half way: it closes.
    expect(drawerLanding(10, DRAWER_THROW, PLACES)).toBe('half');
    expect(drawerLanding(299, DRAWER_THROW, PLACES)).toBe('closed');
    expect(drawerLanding(320, DRAWER_THROW, PLACES)).toBe('closed');
  });

  it('does not count a slow drag as a throw', () => {
    expect(drawerLanding(10, DRAWER_THROW - 1, PLACES)).toBe('full');
  });
});

describe('drawerOffset', () => {
  it('says how far down each place is', () => {
    expect(drawerOffset('full', PLACES)).toBe(0);
    expect(drawerOffset('half', PLACES)).toBe(299);
    expect(drawerOffset('closed', PLACES)).toBe(760);
  });
});
