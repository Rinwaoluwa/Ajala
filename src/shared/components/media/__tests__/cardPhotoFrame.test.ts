import { describe, expect, it } from '@jest/globals';

import {
  CARD_PHOTOS_ASPECT,
  CARD_PHOTOS_TALLEST,
  CARD_PHOTOS_WIDEST,
  cardPhotoBox,
  cardPhotosFrame,
} from '../cardPhotoFrame';

describe('cardPhotosFrame', () => {
  it("takes the first photo's own shape between the limits", () => {
    expect(cardPhotosFrame(0.75)).toBe(0.75); // a phone's portrait, 3:4
    expect(cardPhotosFrame(0.8)).toBe(0.8); // 4:5
    expect(cardPhotosFrame(1)).toBe(1);
    expect(cardPhotosFrame(4 / 3)).toBe(4 / 3); // a phone's landscape
    expect(cardPhotosFrame(1.5)).toBe(1.5); // a camera's landscape, 3:2
    expect(cardPhotosFrame(16 / 9)).toBe(16 / 9);
  });

  it('stops at 3:4 for a taller photo, and at 1.91 to 1 for a wider', () => {
    expect(CARD_PHOTOS_TALLEST).toBe(0.75);
    expect(cardPhotosFrame(2 / 3)).toBe(0.75); // a camera's portrait, 2:3
    expect(cardPhotosFrame(9 / 16)).toBe(0.75); // a phone's tall photo
    expect(cardPhotosFrame(1 / 3)).toBe(0.75);
    expect(cardPhotosFrame(3)).toBe(CARD_PHOTOS_WIDEST);
  });

  it('is square until the shape is known, or when it is nonsense', () => {
    expect(cardPhotosFrame(null)).toBe(CARD_PHOTOS_ASPECT);
    expect(cardPhotosFrame(0)).toBe(CARD_PHOTOS_ASPECT);
    expect(cardPhotosFrame(Number.NaN)).toBe(CARD_PHOTOS_ASPECT);
  });

  it('leaves a phone alone: 3:4 is under the share of the screen', () => {
    // The card is 18 narrower than the screen.
    expect(cardPhotosFrame(0.75, { width: 384, screenHeight: 874 })).toBe(0.75); // iPhone 17
    expect(cardPhotosFrame(0.75, { width: 422, screenHeight: 956 })).toBe(0.75); // the largest iPhone
    expect(cardPhotosFrame(0.75, { width: 342, screenHeight: 800 })).toBe(0.75); // a 360 × 800 Android
    expect(cardPhotosFrame(0.75, { width: 357, screenHeight: 667 })).toBe(0.75); // an older 375 × 667 iPhone
    // A wide photo is as it is.
    expect(cardPhotosFrame(1.5, { width: 384, screenHeight: 874 })).toBe(1.5);
  });

  it("keeps to 75% of the screen's height on a folded-out phone and a tablet", () => {
    // An upright photo on a folded-out phone: at 3:4 it would be 873 tall, more than the screen.
    const folded = cardPhotosFrame(0.75, { width: 655, screenHeight: 841 });
    expect(655 / folded).toBeCloseTo(841 * 0.75, 5);
    // A square photo on a tablet held wide (1180 × 820).
    const tablet = cardPhotosFrame(1, { width: 1162, screenHeight: 820 });
    expect(1162 / tablet).toBeCloseTo(820 * 0.75, 5);
  });
});

describe('cardPhotoBox', () => {
  it("fills the frame with a photo of the frame's shape, or one whose shape is not known", () => {
    expect(cardPhotoBox(0.75, 0.75)).toBeNull();
    expect(cardPhotoBox(1.5, 1.5)).toBeNull();
    expect(cardPhotoBox(null, 0.75)).toBeNull();
    expect(cardPhotoBox(Number.NaN, 0.75)).toBeNull();
    // The first photo, which made the frame, even one cut down to the limits.
    expect(cardPhotoBox(9 / 16, cardPhotosFrame(9 / 16))).toBeNull();
    expect(cardPhotoBox(3, cardPhotosFrame(3))).toBeNull();
    // Within a hundredth of it: 1080 × 1349 in a 4:5 frame.
    expect(cardPhotoBox(1080 / 1349, 0.8)).toBeNull();
  });

  it('draws a wider photo whole, as wide as the frame, the card above and below it', () => {
    expect(cardPhotoBox(16 / 9, 0.75)).toEqual({ aspect: 16 / 9, fullWidth: true });
    expect(cardPhotoBox(1, 0.75)).toEqual({ aspect: 1, fullWidth: true });
  });

  it('draws a taller photo whole, as tall as the frame, the card at its sides', () => {
    expect(cardPhotoBox(0.75, 16 / 9)).toEqual({ aspect: 0.75, fullWidth: false });
    expect(cardPhotoBox(1, 1.5)).toEqual({ aspect: 1, fullWidth: false });
  });

  it('cuts a photo beyond the limits down to them first', () => {
    expect(cardPhotoBox(9 / 16, 16 / 9)).toEqual({ aspect: 0.75, fullWidth: false });
    expect(cardPhotoBox(9 / 16, 0.75)).toBeNull();
    expect(cardPhotoBox(3, 0.75)).toEqual({ aspect: CARD_PHOTOS_WIDEST, fullWidth: true });
  });

  it('sits the first photo whole in the middle of a frame the screen made wider', () => {
    const frame = cardPhotosFrame(0.75, { width: 655, screenHeight: 841 });
    expect(cardPhotoBox(0.75, frame)).toEqual({ aspect: 0.75, fullWidth: false });
  });
});
