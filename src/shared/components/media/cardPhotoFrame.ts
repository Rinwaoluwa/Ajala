/**
 * The shape of the photos at the head of a list card (`CardPhotos`). Plain
 * sums, apart from the component, so they can be tested.
 *
 * The first photo decides the frame: it takes that photo's own shape, so the
 * photo is seen whole, edge to edge, without being opened (product, 3 Dec:
 * "like Instagram"; 4 Dec: "the first photo should determine the card's
 * shape"). It is one frame for all of a post's photos, so the card does not
 * change height as they are swiped. Two limits:
 *
 *   - No taller than it is wide (product, 4 Dec: "there should be a max
 *     height"). A taller frame filled the screen, and a post's own details
 *     (who, what, when, where, Join) could not be seen with its photo: at
 *     nine to sixteen the photo was 683 points tall on an iPhone 17, where 560
 *     show between the filters and the tab bar. Square, the details fit under
 *     it, with a title of two lines.
 *   - No wider than 1.91 to 1: the widest landscape a feed shows whole.
 *
 * Every photo fills the frame (product, 4 Dec: no blur at a photo's edges). A
 * first photo beyond the limits, and a later photo of another shape than the
 * first, is enlarged in proportion until it does, and what does not fit is cut
 * off evenly at two edges. It is never pulled out of shape, and nothing is
 * drawn beside it. The whole photo is a tap away (`PhotoViewer`).
 *
 * For the same reason the frame never takes more than `SCREEN_SHARE` of the
 * screen's height, where a square would: a short screen (an older phone, 667
 * points high) or a wide one (a folded-out phone). On today's phones a square
 * is under it: 44% of an iPhone 17's height, 43% of a 360 × 800 Android's.
 */

/** Width ÷ height of the tallest frame. */
export const CARD_PHOTOS_TALLEST = 1;
/** Width ÷ height of the widest. */
export const CARD_PHOTOS_WIDEST = 1.91;
/**
 * Width ÷ height before the first photo's shape is known, and of a card in
 * outline (`PostListCardSkeleton`): square, which is what an upright photo's
 * frame will be, so only a wide photo's frame has to settle.
 */
export const CARD_PHOTOS_ASPECT = 1;
/** How much of the screen's height the photos may take. */
const SCREEN_SHARE = 0.45;

/** The frame's width ÷ height for a first photo of `aspect` (null: not known yet). */
export function cardPhotosFrame(
  aspect: number | null,
  room?: { width: number; screenHeight: number },
): number {
  const own = aspect !== null && Number.isFinite(aspect) && aspect > 0 ? aspect : CARD_PHOTOS_ASPECT;
  const frame = Math.min(Math.max(own, CARD_PHOTOS_TALLEST), CARD_PHOTOS_WIDEST);
  if (!room || room.width <= 0 || room.screenHeight <= 0) return frame;
  return Math.max(frame, room.width / (room.screenHeight * SCREEN_SHARE));
}
