/**
 * The shape of the photos at the head of a list card (`CardPhotos`). Plain
 * sums, apart from the component, so they can be tested.
 *
 * A photo is shown the way Instagram shows one (product, 7 Dec: "show the full
 * photo like how instagram does it"): whole, at its own shape, from 3:4
 * upright to 1.91:1 wide. Beyond those it is cut off evenly at two edges down
 * to the nearer one. Instagram does that once, when a photo is posted, and
 * shows every photo in its feed at the shape it was posted at; here nothing is
 * cut when a photo is posted, so the card does it, and the whole photo is a
 * tap away (`PhotoViewer`). 3:4 has been Instagram's tallest since May 2025
 * (4:5 before).
 *
 * The first photo decides the frame (product, 4 Dec: "the first photo should
 * determine the card's shape"): its own shape, held between the limits, so it
 * fills the frame edge to edge. It is one frame for all of a post's photos, so
 * the card does not change height as they are swiped. A later photo of another
 * shape is whole in it too, at its own shape held between the limits, as wide
 * as the frame or as tall, in the middle, with the card's own colour above and
 * below it or at its sides (`cardPhotoBox`): Instagram's carousels of mixed
 * shapes since 2025. Nothing blurred is drawn beside a photo (product, 4 Dec).
 *
 * Until 7 Dec no frame was taller than it was wide (product, 4 Dec: "there
 * should be a max height"), so a post's details showed with its photo: a
 * square is 384 points tall on an iPhone 17, of the 560 that show between the
 * filters and the tab bar. At 3:4 an upright photo is 512, and the details are
 * mostly below it, as Instagram's caption is.
 *
 * The frame never takes more than `SCREEN_SHARE` of the screen's height. On a
 * phone 3:4 is under it: 59% of an iPhone 17's height, 71% of an older 375 ×
 * 667 one's. On a tablet or a folded-out phone it would not be, so there the
 * frame is wider than the first photo and the photo sits whole in the middle
 * of it, the frame's colour at its sides.
 */

/** Width ÷ height of the tallest photo shown whole: 3:4. */
export const CARD_PHOTOS_TALLEST = 3 / 4;
/** Width ÷ height of the widest. */
export const CARD_PHOTOS_WIDEST = 1.91;
/**
 * Width ÷ height before the first photo's shape is known, and of a card in
 * outline (`PostListCardSkeleton`): square, between an upright photo's frame
 * and a wide one's, so neither has far to settle.
 */
export const CARD_PHOTOS_ASPECT = 1;
/** How much of the screen's height the photos may take. */
const SCREEN_SHARE = 0.75;
/**
 * A photo this near the frame's shape (a hundredth) fills it: the sliver cut
 * off is not seen, where a band that thin would be.
 */
const NEAR = 0.01;

/** A shape (width ÷ height) that makes sense: positive and finite. */
function known(aspect: number | null): aspect is number {
  return aspect !== null && Number.isFinite(aspect) && aspect > 0;
}

/** A photo's shape held between the tallest and the widest shown whole. */
function held(aspect: number): number {
  return Math.min(Math.max(aspect, CARD_PHOTOS_TALLEST), CARD_PHOTOS_WIDEST);
}

/** The frame's width ÷ height for a first photo of `aspect` (null: not known yet). */
export function cardPhotosFrame(
  aspect: number | null,
  room?: { width: number; screenHeight: number },
): number {
  const frame = held(known(aspect) ? aspect : CARD_PHOTOS_ASPECT);
  if (!room || room.width <= 0 || room.screenHeight <= 0) return frame;
  return Math.max(frame, room.width / (room.screenHeight * SCREEN_SHARE));
}

/**
 * Where a photo of `aspect` is drawn in a frame of `frame` (both width ÷
 * height): at its own shape held between the limits, as wide as the frame
 * (`fullWidth`, the card's colour above and below it) or as tall (at its
 * sides), in the middle. Null when it fills the frame: its shape is the
 * frame's, or not known yet.
 */
export function cardPhotoBox(
  aspect: number | null,
  frame: number,
): { aspect: number; fullWidth: boolean } | null {
  if (!known(aspect) || !known(frame)) return null;
  const own = held(aspect);
  if (Math.abs(own / frame - 1) < NEAR) return null;
  return { aspect: own, fullWidth: own > frame };
}
