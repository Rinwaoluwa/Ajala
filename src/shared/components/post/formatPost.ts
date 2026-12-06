/**
 * The words on a post card. A card's date and time as the designs write them: "Thu 22 Oct" and "18:00"
 * on the older cards, "Sunday, 6 December at 5:00 PM" on a list card, in the event's own moment, shown
 * in the phone's time zone. And where it is, in full (`placeLine`).
 */

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

export function formatCardDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = Object.fromEntries(DAY.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.weekday} ${parts.day} ${parts.month}`;
}

export function formatCardTime(iso: string): string | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : TIME.format(date);
}

const CLOCK = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/**
 * A short day, for a row with little room (a hidden post's line, a repeating
 * trip's): "Thu 26 Nov", and the year only when it is not this one ("Thu 7 Jan
 * 2027"). This year goes without saying.
 */
export function formatCardDay(iso: string | null, now: Date = new Date()): string | null {
  const day = iso ? formatCardDate(iso) : null;
  if (!iso || !day) return null;
  const year = new Date(iso).getFullYear();
  return year === now.getFullYear() ? day : `${day} ${year}`;
}

/** The time on a post's list card, on a twelve-hour clock as the design writes it: "6:00 PM". */
export function formatClock(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : CLOCK.format(date);
}

const LONG_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * The day on a post's list card (`PostListCard`), which has a line to itself
 * (product, 6 Dec): "Sunday, 6 December", and the year only when it is not this
 * one ("Thursday, 7 January 2027"). Put together from its parts, so the comma
 * does not depend on the phone's own date rules.
 */
export function formatCardLongDay(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = Object.fromEntries(LONG_DAY.formatToParts(date).map((p) => [p.type, p.value]));
  const day = `${parts.weekday}, ${parts.day} ${parts.month}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

/** When, as a list card's one line: the day, then the time: "Sunday, 6 December at 5:00 PM". */
export function whenLine(day: string | null, time: string | null): string | null {
  if (!day) return null;
  return time ? `${day} at ${time}` : day;
}

/** "7 km away" — whole kilometres from 1, "Under 1 km" below. */
export function formatDistance(km: number | null): string | null {
  if (km === null || !Number.isFinite(km)) return null;
  return km < 1 ? 'Under 1 km away' : `${Math.round(km)} km away`;
}

/** A line's parts, as its commas divide it: "Lagos, Nigeria" is "Lagos" and "Nigeria". */
const partsOf = (line: string) => line.split(',').map((p) => p.trim()).filter(Boolean);

/**
 * Where a post is, for its card, as the post has it (product, 6 Dec): the
 * place's name, then the city and country around it, "Lekki–Ikoyi Link Bridge,
 * Lekki, Lagos, Nigeria". Nothing is shortened or worked out.
 *
 * The one thing left out is a repeat: where the name already ends with the
 * start of the city's line, only the rest of that line follows it. So a post
 * with no place of its own, whose name is its city ("Lagos", or "Lagos,
 * Nigeria"), reads "Lagos, Nigeria" once.
 */
export function placeLine(placeName: string | null, localityLabel: string | null): string | null {
  const name = placeName?.trim() || null;
  const locality = localityLabel?.trim() || null;
  if (!name || !locality) return name ?? locality;
  const said = partsOf(name).map((p) => p.toLowerCase());
  const around = partsOf(locality);
  // How many of the city's parts the name already ends with.
  let repeated = 0;
  for (let count = Math.min(said.length, around.length); count > 0 && repeated === 0; count -= 1) {
    const tail = said.slice(said.length - count);
    if (around.slice(0, count).every((p, i) => p.toLowerCase() === tail[i])) repeated = count;
  }
  const rest = around.slice(repeated);
  return rest.length > 0 ? `${name}, ${rest.join(', ')}` : name;
}
