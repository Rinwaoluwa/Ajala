import { describe, expect, it } from '@jest/globals';

import { CARD_PHOTOS_ASPECT, CARD_PHOTOS_TALLEST, CARD_PHOTOS_WIDEST, cardPhotosFrame } from '../cardPhotoFrame';

describe('cardPhotosFrame', () => {
  it("takes the first photo's own shape between the limits", () => {
    expect(cardPhotosFrame(1)).toBe(1);
    expect(cardPhotosFrame(4 / 3)).toBe(4 / 3); // a phone's landscape
    expect(cardPhotosFrame(1.5)).toBe(1.5); // a camera's landscape, 3:2
    expect(cardPhotosFrame(16 / 9)).toBe(16 / 9);
  });

  it('stops at a square for an upright photo, and at 1.91 to 1 for a wider', () => {
    expect(CARD_PHOTOS_TALLEST).toBe(1);
    expect(cardPhotosFrame(0.8)).toBe(1); // 4:5
    expect(cardPhotosFrame(0.75)).toBe(1); // a phone's portrait, 3:4
    expect(cardPhotosFrame(9 / 16)).toBe(1); // a phone's tall photo
    expect(cardPhotosFrame(1 / 3)).toBe(1);
    expect(cardPhotosFrame(3)).toBe(CARD_PHOTOS_WIDEST);
  });

  it('is square until the shape is known, or when it is nonsense', () => {
    expect(cardPhotosFrame(null)).toBe(CARD_PHOTOS_ASPECT);
    expect(cardPhotosFrame(0)).toBe(CARD_PHOTOS_ASPECT);
    expect(cardPhotosFrame(Number.NaN)).toBe(CARD_PHOTOS_ASPECT);
  });

  it("leaves today's phones alone: a square is under the share of the screen", () => {
    // The card is 18 narrower than the screen.
    expect(cardPhotosFrame(0.75, { width: 384, screenHeight: 874 })).toBe(1); // iPhone 17
    expect(cardPhotosFrame(0.75, { width: 422, screenHeight: 956 })).toBe(1); // the largest iPhone
    expect(cardPhotosFrame(0.75, { width: 342, screenHeight: 800 })).toBe(1); // a 360 × 800 Android
    // A wide photo is as it is.
    expect(cardPhotosFrame(1.5, { width: 384, screenHeight: 874 })).toBe(1.5);
  });

  it("keeps to 45% of the screen's height on a short screen and on a wide one", () => {
    // An upright photo on a short phone (375 × 667): a square would be 54% of it.
    const short = cardPhotosFrame(0.75, { width: 357, screenHeight: 667 });
    expect(357 / short).toBeCloseTo(667 * 0.45, 5);
    // A landscape photo on a folded-out phone.
    const wide = cardPhotosFrame(1.5, { width: 655, screenHeight: 841 });
    expect(655 / wide).toBeCloseTo(841 * 0.45, 5);
  });
});
