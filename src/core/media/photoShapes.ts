import { Image } from 'expo-image';

/**
 * A photo's shape (its width ÷ height), found out before the photo is drawn.
 *
 * A list card's photos stand as tall as the first of them is (`CardPhotos`), so
 * the card has to know that photo's shape before it draws. Without it the card
 * would change height as the photo arrived and push the rest of the list about.
 *
 * The API sends three sizes of each photo and no measurements (request B19 in
 * docs/api/backend-requests.md). Until it does, the shape is read from the
 * smallest copy: 200 px on its long edge, a few kilobytes, and the photo's own
 * shape. `fillCoverShapes` does that for a page of a list before the list is
 * handed on, so its cards are the right height from their first frame. The
 * small copy is then on the phone, and the card shows it while the card-size
 * photo loads.
 *
 * What is found is remembered by address for as long as the app runs
 * (`photoShape`): a list asked for again measures nothing twice, and a card
 * whose shape the list could not find in time finds it here once anything has
 * loaded the photo.
 *
 * The only file besides `CardPhotos` and the viewer that loads an image.
 */

/** What a list's post carries for the photo at the head of its card. */
export type CoverPhoto = {
  /** The first photo's smallest copy (200 px); null when the post has no photo. */
  imageThumbUrl: string | null;
  /** The first photo's width ÷ height; null until it is known. */
  imageAspect: number | null;
};

/**
 * How long a page of a list waits for its photos' shapes. On a usual connection
 * they are in well inside it. On a poor one the list is shown anyway, and a card
 * settles to its photo's shape when the photo lands.
 */
export const COVER_SHAPES_WAIT_MS = 1500;

/** Shapes kept: far more than a session shows, and the oldest go first. */
const KEPT = 2000;

const known = new Map<string, number>();
const underWay = new Map<string, Promise<number | null>>();

/** A photo's width ÷ height when it has been seen this run, by any of its addresses that was measured. */
export function photoShape(url: string | null | undefined): number | null {
  return url ? (known.get(url) ?? null) : null;
}

/** Notes a photo's shape, learnt from the photo itself as it loaded. */
export function rememberPhotoShape(url: string, aspect: number): void {
  if (!url || !Number.isFinite(aspect) || aspect <= 0) return;
  if (!known.has(url) && known.size >= KEPT) {
    const oldest = known.keys().next();
    if (!oldest.done) known.delete(oldest.value);
  }
  known.set(url, aspect);
}

/** Loads a photo (from the phone when it is there) and reads its shape. Null when it cannot be loaded. */
function measure(url: string): Promise<number | null> {
  const found = known.get(url);
  if (found !== undefined) return Promise.resolve(found);
  const already = underWay.get(url);
  if (already) return already;
  const job = Image.loadAsync(url)
    .then((image) => {
      const aspect = image.width > 0 && image.height > 0 ? image.width / image.height : null;
      // Only its size was wanted: let the picture go rather than wait for the collector.
      image.release();
      if (aspect !== null) rememberPhotoShape(url, aspect);
      return aspect;
    })
    .catch(() => null)
    .finally(() => underWay.delete(url));
  underWay.set(url, job);
  return job;
}

/**
 * Fills in `imageAspect` on each post that has a photo and no shape yet, from
 * its smallest copy. Resolves when every shape is in or `waitMs` has passed,
 * whichever is first; a post it ran out of time for keeps `null`, and nothing
 * is written to it afterwards (it has been handed on by then).
 *
 * For posts fresh from a mapper: it writes to them where they are.
 */
export async function fillCoverShapes<T extends CoverPhoto>(
  items: readonly T[],
  waitMs: number = COVER_SHAPES_WAIT_MS,
): Promise<void> {
  const missing: T[] = [];
  for (const item of items) {
    if (item.imageAspect !== null || !item.imageThumbUrl) continue;
    const found = known.get(item.imageThumbUrl);
    if (found !== undefined) item.imageAspect = found;
    else missing.push(item);
  }
  if (missing.length === 0) return;

  let open = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const all = Promise.all(
    missing.map(async (item) => {
      const aspect = await measure(item.imageThumbUrl as string);
      if (open && aspect !== null) item.imageAspect = aspect;
    }),
  );
  const wait = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, waitMs);
  });
  await Promise.race([all, wait]);
  open = false;
  clearTimeout(timer);
}

/** For tests: forget every shape. */
export function forgetPhotoShapes(): void {
  known.clear();
  underWay.clear();
}
