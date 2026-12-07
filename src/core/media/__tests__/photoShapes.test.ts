import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Image } from 'expo-image';

import { fillCoverShapes, forgetPhotoShapes, photoShape, rememberPhotoShape } from '../photoShapes';

jest.mock('expo-image', () => ({ Image: { loadAsync: jest.fn() } }));

type Loaded = { width: number; height: number; release: () => void };
const load = Image.loadAsync as unknown as jest.Mock<(url: string) => Promise<Loaded>>;
const picture = (width: number, height: number): Loaded => ({ width, height, release: jest.fn() });
const post = (thumb: string | null, aspect: number | null = null) => ({ imageThumbUrl: thumb, imageAspect: aspect });

beforeEach(() => {
  forgetPhotoShapes();
  load.mockReset();
});

describe('fillCoverShapes', () => {
  it("reads each post's shape from its smallest photo, and lets the picture go", async () => {
    const tall = picture(150, 200);
    load.mockImplementation(async (url) => (url === 'tall' ? tall : picture(200, 133)));
    const posts = [post('tall'), post('wide')];
    await fillCoverShapes(posts);
    expect(posts.map((p) => p.imageAspect)).toEqual([0.75, 200 / 133]);
    expect(tall.release).toHaveBeenCalled();
  });

  it('leaves alone a post with no photo, and one whose shape is already known', async () => {
    const posts = [post(null), post('sent', 1.5)];
    await fillCoverShapes(posts);
    expect(load).not.toHaveBeenCalled();
    expect(posts.map((p) => p.imageAspect)).toEqual([null, 1.5]);
  });

  it('measures a photo once, however often it is asked for', async () => {
    load.mockResolvedValue(picture(200, 100));
    await fillCoverShapes([post('same'), post('same')]);
    await fillCoverShapes([post('same')]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(photoShape('same')).toBe(2);
  });

  it('leaves a photo that will not load without a shape', async () => {
    load.mockRejectedValue(new Error('403'));
    const posts = [post('gone')];
    await fillCoverShapes(posts);
    expect(posts[0]?.imageAspect).toBeNull();
    expect(photoShape('gone')).toBeNull();
  });

  it('gives up waiting after its time, writes nothing late, and still remembers what arrives', async () => {
    jest.useFakeTimers();
    try {
      let arrive: (image: Loaded) => void = () => {};
      load.mockImplementation(() => new Promise<Loaded>((resolve) => (arrive = resolve)));
      const posts = [post('slow')];
      const filling = fillCoverShapes(posts, 1000);
      await jest.advanceTimersByTimeAsync(1000);
      await filling;
      expect(posts[0]?.imageAspect).toBeNull();

      arrive(picture(100, 200));
      await jest.advanceTimersByTimeAsync(0);
      // The post has been handed on: it is not written to. A card looks the shape up instead.
      expect(posts[0]?.imageAspect).toBeNull();
      expect(photoShape('slow')).toBe(0.5);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('rememberPhotoShape', () => {
  it('keeps a shape learnt from the photo itself, and refuses nonsense', () => {
    rememberPhotoShape('a', 4 / 3);
    rememberPhotoShape('b', 0);
    rememberPhotoShape('c', Number.NaN);
    expect(photoShape('a')).toBe(4 / 3);
    expect(photoShape('b')).toBeNull();
    expect(photoShape('c')).toBeNull();
    expect(photoShape(null)).toBeNull();
  });
});
