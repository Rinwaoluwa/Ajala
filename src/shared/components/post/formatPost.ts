/**
 * The words on a post card. A card's date and time as the designs write them: "Thu 22 Oct" and "18:00"
 * on the older cards, "Thu 26 Nov" and "6:00 PM" on a list card, in the event's own moment, shown in
 * the phone's time zone.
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
 * The day on a post's list card (`PostListCard`): "Thu 26 Nov", and the year
 * only when it is not this one ("Thu 7 Jan 2027"). The design writes the year
 * every time; on a phone the line is short of room for where it is, and this
 * year goes without saying.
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

/** "7 km away" — whole kilometres from 1, "Under 1 km" below. */
export function formatDistance(km: number | null): string | null {
  if (km === null || !Number.isFinite(km)) return null;
  return km < 1 ? 'Under 1 km away' : `${Math.round(km)} km away`;
}

/** A road, not an area: the last word of a street's name as Google writes it. */
const ROAD = /\b(rd|road|st|street|ave|avenue|dr|drive|way|close|cres|crescent|expy|expressway|hwy|highway|brg|bridge|ln|lane|blvd|boulevard)\.?$/i;

/**
 * The area of the city a post is in, for its card: "Yaba", "Surulere",
 * "Victoria Island". Lagos is one city to Google, so a post's city says
 * "Lagos" whether it is in Yaba or Lekki; the area is read from its address.
 *
 *   - A city of three parts ("Lekki, Lagos, Nigeria") is an area already.
 *   - Otherwise the address part just before the city's own ("Surulere" in
 *     "…, Surulere, Lagos 101241, Lagos, Nigeria"), unless it is a street, a
 *     number or a plus code, or the place's own name.
 *   - With none of that, the city.
 */
export function areaOf(
  localityLabel: string | null,
  formattedAddress: string | null,
  placeName: string | null = null,
): string | null {
  const locality = (localityLabel ?? '').split(',').map((p) => p.trim()).filter(Boolean);
  const city = locality[0] ?? null;
  if (locality.length >= 3) return city;
  if (!city || !formattedAddress) return city;
  const parts = formattedAddress.split(',').map((p) => p.trim()).filter(Boolean);
  const at = parts.findIndex((p) => p === city || p.startsWith(`${city} `));
  const before = at > 0 ? parts[at - 1]! : null;
  const isArea =
    before !== null &&
    !/\d/.test(before) &&
    !ROAD.test(before) &&
    before.toLowerCase() !== (placeName ?? '').trim().toLowerCase();
  return isArea ? before : city;
}
