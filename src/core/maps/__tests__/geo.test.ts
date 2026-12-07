import { describe, expect, it } from '@jest/globals';

import {
  MAX_BBOX_SPAN,
  bboxParam,
  cameraShowing,
  cornersOf,
  flightBetween,
  flightMs,
  regionAround,
  regionCovering,
  regionToBbox,
  type MapCamera,
  type MapFrame,
} from '../geo';

describe('regionToBbox', () => {
  it('covers the visible region', () => {
    expect(regionToBbox({ latitude: 6.5, longitude: 3.4, latitudeDelta: 0.2, longitudeDelta: 0.1 })).toEqual({
      west: 3.35,
      south: 6.4,
      east: 3.45,
      north: 6.6,
    });
  });

  it('shrinks a zoomed-out view around its centre to under the API limit', () => {
    const box = regionToBbox({ latitude: 0, longitude: 0, latitudeDelta: 40, longitudeDelta: 60 });
    expect(box.north - box.south).toBeLessThan(5);
    expect(box.east - box.west).toBeLessThan(5);
    expect(box.north - box.south).toBeCloseTo(MAX_BBOX_SPAN, 3);
    expect(box.north + box.south).toBeCloseTo(0, 6);
  });

  it('stays on the globe', () => {
    const box = regionToBbox({ latitude: 89, longitude: 179, latitudeDelta: 4, longitudeDelta: 4 });
    expect(box.north).toBe(90);
    expect(box.east).toBe(180);
  });

  it('formats as west,south,east,north', () => {
    expect(bboxParam({ west: 1, south: 2, east: 3, north: 4 })).toBe('1,2,3,4');
  });
});

describe('regionAround', () => {
  it('centres a city-sized view', () => {
    expect(regionAround(6.5, 3.4)).toEqual({
      latitude: 6.5,
      longitude: 3.4,
      latitudeDelta: 0.08,
      longitudeDelta: 0.08,
    });
  });
});

describe('regionCovering', () => {
  const at = (latitude: number, longitude: number) => ({ latitude, longitude });

  it('frames the points with room around them', () => {
    const region = regionCovering([at(6.4, 3.3), at(6.6, 3.5)]);
    expect(region?.latitude).toBeCloseTo(6.5);
    expect(region?.longitude).toBeCloseTo(3.4);
    expect(region?.latitudeDelta).toBeCloseTo(0.27);
    expect(region?.longitudeDelta).toBeCloseTo(0.27);
  });

  it('gives one point a neighbourhood, not the closest zoom', () => {
    expect(regionCovering([at(6.45, 3.4)])).toEqual({
      latitude: 6.45,
      longitude: 3.4,
      latitudeDelta: 0.03,
      longitudeDelta: 0.03,
    });
  });

  it('keeps to the points near where the person is', () => {
    // Lagos, with one match in London.
    const region = regionCovering([at(6.4, 3.3), at(6.6, 3.5), at(51.5, -0.12)], { around: at(6.45, 3.4) });
    expect(region?.latitude).toBeCloseTo(6.5);
    expect(region?.latitudeDelta).toBeLessThan(1);
    // Nothing near: all of them, rather than nothing.
    expect(regionCovering([at(51.5, -0.12)], { around: at(6.45, 3.4) })?.latitude).toBeCloseTo(51.5);
  });

  it('has nothing to frame without points', () => {
    expect(regionCovering([])).toBeNull();
  });
});

// An iPhone 17's map as Explore lays it out: full screen, padded under the search and over the tab bar.
const PHONE: MapFrame = { width: 402, height: 874, padding: { top: 172, right: 0, bottom: 106, left: 0 } };
const VICTORIA_ISLAND = regionAround(6.4281, 3.4219, 0.03);

/** Where a latitude is drawn on the map, in points from its top, for a camera: the map's own arithmetic, the other way. */
function screenY(latitude: number, camera: MapCamera, frame: MapFrame): number {
  const y = (lat: number) => {
    const sin = Math.sin((lat * Math.PI) / 180);
    return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
  };
  const middle = (frame.padding.top + frame.height - frame.padding.bottom) / 2;
  return middle + (y(latitude) - y(camera.latitude)) * 256 * 2 ** camera.zoom;
}

describe('cameraShowing', () => {
  it('is the camera the map itself chooses for a region', () => {
    // Measured on the simulator: Google Maps shows this region at zoom 14.2 in this frame.
    const camera = cameraShowing(VICTORIA_ISLAND, PHONE);
    expect(camera.zoom).toBeCloseTo(14.2, 1);
    expect(camera.latitude).toBeCloseTo(6.4281, 4);
    expect(camera.longitude).toBeCloseTo(3.4219, 4);
  });

  it('frames the region in what a drawer over the lower half leaves', () => {
    const clear = { ...PHONE.padding, bottom: 437 };
    const camera = cameraShowing(VICTORIA_ISLAND, PHONE, clear);
    // Further out, since there is less room, and looking south of the region, which lifts it.
    expect(camera.zoom).toBeLessThan(14.2);
    expect(camera.latitude).toBeLessThan(6.4281);
    expect(camera.longitude).toBeCloseTo(3.4219, 4);
    // The region's middle is the middle of the clear part, and its edges are inside it.
    const top = clear.top;
    const foot = PHONE.height - clear.bottom;
    expect(screenY(6.4281, camera, PHONE)).toBeCloseTo((top + foot) / 2, 0);
    expect(screenY(6.4281 + 0.015, camera, PHONE)).toBeGreaterThanOrEqual(top - 0.5);
    expect(screenY(6.4281 - 0.015, camera, PHONE)).toBeLessThanOrEqual(foot + 0.5);
  });

  it('fits a wide region by its width', () => {
    const wide = { latitude: 6.45, longitude: 3.4, latitudeDelta: 0.01, longitudeDelta: 0.4 };
    // 0.4° across 402 points.
    expect(cameraShowing(wide, PHONE).zoom).toBeCloseTo(Math.log2((402 * 360) / (256 * 0.4)), 5);
  });

  it('stays within what a map can zoom to', () => {
    expect(cameraShowing(regionAround(0, 0, 400), PHONE).zoom).toBe(2);
    expect(cameraShowing(regionAround(6.45, 3.4, 0), PHONE).zoom).toBe(20);
  });
});

describe('flightBetween', () => {
  const lagos: MapCamera = { latitude: 6.453, longitude: 3.396, zoom: 12.79 };
  const island: MapCamera = { latitude: 6.4281, longitude: 3.4219, zoom: 14.2 };
  const ibadan: MapCamera = { latitude: 7.3775, longitude: 3.947, zoom: 14.2 };
  const SPAN = 874;

  it('starts and ends exactly where it was asked to', () => {
    const flight = flightBetween(lagos, island, SPAN);
    expect(flight.at(0)).toEqual(lagos);
    expect(flight.at(1)).toEqual(island);
    expect(flight.at(-1)).toEqual(lagos);
    expect(flight.at(2)).toEqual(island);
  });

  it('arrives without a jump at the end', () => {
    for (const to of [island, ibadan]) {
      const nearly = flightBetween(lagos, to, SPAN).at(0.999);
      expect(nearly.latitude).toBeCloseTo(to.latitude, 2);
      expect(nearly.longitude).toBeCloseTo(to.longitude, 2);
      expect(nearly.zoom).toBeCloseTo(to.zoom, 1);
    }
  });

  it('glides to somewhere near by, closing in all the way', () => {
    const flight = flightBetween(lagos, island, SPAN);
    let last = lagos.zoom;
    for (let k = 0.1; k <= 1; k += 0.1) {
      const zoom = flight.at(k).zoom;
      expect(zoom).toBeGreaterThanOrEqual(last - 1e-9);
      last = zoom;
    }
  });

  it('draws back on the way to somewhere far off, far enough to see both ends', () => {
    // Victoria Island to Ibadan, about 120 km, at street level at both ends.
    const flight = flightBetween(island, ibadan, SPAN);
    const half = flight.at(0.5);
    expect(half.zoom).toBeLessThan(island.zoom - 3);
    // Half way there on the ground, by symmetry.
    expect(half.longitude).toBeCloseTo((island.longitude + ibadan.longitude) / 2, 2);
    // Out first, then in.
    expect(flight.at(0.25).zoom).toBeLessThan(island.zoom);
    expect(flight.at(0.25).zoom).toBeGreaterThan(half.zoom);
    expect(flight.at(0.75).zoom).toBeGreaterThan(half.zoom);
  });

  it('only zooms when it is going nowhere', () => {
    const closer = { ...lagos, zoom: 15 };
    const flight = flightBetween(lagos, closer, SPAN);
    const half = flight.at(0.5);
    expect(half.latitude).toBeCloseTo(lagos.latitude, 6);
    expect(half.longitude).toBeCloseTo(lagos.longitude, 6);
    expect(half.zoom).toBeGreaterThan(lagos.zoom);
    expect(half.zoom).toBeLessThan(15);
  });

  it('goes the short way round the world', () => {
    const half = flightBetween(
      { latitude: 0, longitude: 179, zoom: 8 },
      { latitude: 0, longitude: -179, zoom: 8 },
      SPAN,
    ).at(0.5);
    expect(Math.abs(half.longitude)).toBeGreaterThan(179);
  });
});

describe('flightMs', () => {
  const lagos: MapCamera = { latitude: 6.453, longitude: 3.396, zoom: 12.79 };

  it('is no time at all when the camera is already there', () => {
    expect(flightMs(flightBetween(lagos, lagos, 874))).toBe(0);
  });

  it('takes about two thirds of a second to somewhere near by', () => {
    const ms = flightMs(flightBetween(lagos, { latitude: 6.4281, longitude: 3.4219, zoom: 14.2 }, 874));
    expect(ms).toBeGreaterThan(500);
    expect(ms).toBeLessThan(900);
  });

  it('is never a snap and never a wait', () => {
    expect(flightMs({ length: 0.05 })).toBe(450);
    expect(flightMs({ length: 40 })).toBe(1800);
  });
});

describe('cornersOf', () => {
  it('gives the south-west and north-east corners', () => {
    expect(cornersOf({ latitude: 6.5, longitude: 3.5, latitudeDelta: 0.2, longitudeDelta: 0.4 })).toEqual([
      { latitude: 6.4, longitude: 3.3 },
      { latitude: 6.6, longitude: 3.7 },
    ]);
  });
});
