import { describe, expect, it } from '@jest/globals';

import {
  formatCardDate,
  formatCardDay,
  formatCardLongDay,
  formatClock,
  formatDistance,
  placeLine,
  whenLine,
} from '../formatPost';

describe('post card text', () => {
  it('writes distances the way the card does', () => {
    expect(formatDistance(7.4)).toBe('7 km away');
    expect(formatDistance(0.3)).toBe('Under 1 km away');
    expect(formatDistance(null)).toBeNull();
  });

  it('writes the date as "Thu 22 Oct"', () => {
    expect(formatCardDate('2026-10-22T12:00:00Z')).toBe('Thu 22 Oct');
    expect(formatCardDate('not a date')).toBeNull();
  });
});

describe('a list card’s day and time', () => {
  // Midday UTC: the same calendar day wherever the tests run.
  const NOW = new Date('2026-11-24T12:00:00Z');

  it('writes the weekday, the day and the month', () => {
    expect(formatCardDay('2026-11-26T12:00:00Z', NOW)).toBe('Thu 26 Nov');
  });

  it('adds the year only when it is not this one', () => {
    expect(formatCardDay('2027-01-07T12:00:00Z', NOW)).toBe('Thu 7 Jan 2027');
    expect(formatCardDay('2025-12-25T12:00:00Z', NOW)).toBe('Thu 25 Dec 2025');
  });

  it('writes nothing for a post with no date, or one it cannot read', () => {
    expect(formatCardDay(null, NOW)).toBeNull();
    expect(formatCardDay('not a date', NOW)).toBeNull();
    expect(formatClock(null)).toBeNull();
    expect(formatClock('not a date')).toBeNull();
  });

  it('writes the time on a twelve-hour clock', () => {
    expect(formatClock('2026-11-26T12:00:00Z')).toMatch(/^\d{1,2}:00\s?(AM|PM)$/);
  });
});

describe('a list card’s line of when', () => {
  const NOW = new Date('2026-11-24T12:00:00Z');

  it('writes the day in full', () => {
    expect(formatCardLongDay('2026-12-06T12:00:00Z', NOW)).toBe('Sunday, 6 December');
  });

  it('adds the year only when it is not this one', () => {
    expect(formatCardLongDay('2027-01-07T12:00:00Z', NOW)).toBe('Thursday, 7 January 2027');
  });

  it('writes nothing for a post with no date, or one it cannot read', () => {
    expect(formatCardLongDay(null, NOW)).toBeNull();
    expect(formatCardLongDay('not a date', NOW)).toBeNull();
  });

  it('puts the time after the day', () => {
    expect(whenLine('Sunday, 6 December', '5:00 PM')).toBe('Sunday, 6 December at 5:00 PM');
    expect(whenLine('18–20 Oct', null)).toBe('18–20 Oct');
    expect(whenLine(null, '5:00 PM')).toBeNull();
  });
});

describe('where a card says a post is', () => {
  it('writes the place, then the city and country around it, in full', () => {
    expect(placeLine('Lekki–Ikoyi Link Bridge', 'Lekki, Lagos, Nigeria')).toBe(
      'Lekki–Ikoyi Link Bridge, Lekki, Lagos, Nigeria',
    );
    expect(placeLine('Terra Kulture', 'Lagos, Nigeria')).toBe('Terra Kulture, Lagos, Nigeria');
  });

  it('does not say the city twice', () => {
    // A post with no place of its own is named after its city.
    expect(placeLine('Lagos', 'Lagos, Nigeria')).toBe('Lagos, Nigeria');
    expect(placeLine('Lagos, Nigeria', 'Lagos, Nigeria')).toBe('Lagos, Nigeria');
    // A name typed with its city, or with all of it.
    expect(placeLine('Terra Kulture, Victoria Island, Lagos', 'Lagos, Nigeria')).toBe(
      'Terra Kulture, Victoria Island, Lagos, Nigeria',
    );
    expect(placeLine('Nike Art Gallery, lekki, lagos, nigeria', 'Lekki, Lagos, Nigeria')).toBe(
      'Nike Art Gallery, lekki, lagos, nigeria',
    );
  });

  it('writes what there is when one is missing, and nothing with neither', () => {
    expect(placeLine('Freedom Park', null)).toBe('Freedom Park');
    expect(placeLine(null, 'Accra, Ghana')).toBe('Accra, Ghana');
    expect(placeLine('  ', null)).toBeNull();
    expect(placeLine(null, null)).toBeNull();
  });
});
