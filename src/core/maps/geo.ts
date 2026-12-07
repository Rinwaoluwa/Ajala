/**
 * Map geometry the app works in, free of any map SDK so it can be tested and
 * used by a repository: a visible region, the box the API asks pins for, and
 * the camera (where it must be to show a region, and how it flies there).
 */

/** What the map shows: its centre and how many degrees it spans each way. */
export type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

/** `west,south,east,north`, as `GET /map/pins?bbox=` takes it (spec §2.11). */
export type Bbox = { west: number; south: number; east: number; north: number };

/**
 * The API refuses a box 5° or more on a side (400). Zoomed out past that, the
 * box is shrunk around the centre to just under it: the pins nearest the middle
 * still come back, rather than none.
 */
export const MAX_BBOX_SPAN = 4.99;

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

/** The box a region covers, clamped to the API's limit and to the globe. */
export function regionToBbox(region: MapRegion, maxSpan = MAX_BBOX_SPAN): Bbox {
  const halfLat = Math.min(Math.abs(region.latitudeDelta), maxSpan) / 2;
  const halfLng = Math.min(Math.abs(region.longitudeDelta), maxSpan) / 2;
  const round = (n: number) => Math.round(n * 1e4) / 1e4;
  return {
    west: round(clamp(region.longitude - halfLng, -180, 180)),
    south: round(clamp(region.latitude - halfLat, -90, 90)),
    east: round(clamp(region.longitude + halfLng, -180, 180)),
    north: round(clamp(region.latitude + halfLat, -90, 90)),
  };
}

export const bboxParam = (b: Bbox) => `${b.west},${b.south},${b.east},${b.north}`;

/**
 * A city-sized view around a point: about 9 km tall at the default span, the
 * scale the Explore designs draw pins at.
 */
export function regionAround(latitude: number, longitude: number, span = 0.08): MapRegion {
  return { latitude, longitude, latitudeDelta: span, longitudeDelta: span };
}

/**
 * The view that frames a set of points (the pins of a chosen interest), with
 * room around them so none sits on the edge. One point, or points on top of
 * each other, get a neighbourhood-sized view (`minSpan`) rather than the
 * closest zoom there is.
 *
 * `around` keeps it local: with it, only the points within `reach` degrees of
 * it are framed (about 110 km a degree), so one far-away match does not pull
 * the map out to a continent. If none is that close, all are framed.
 *
 * Null with no points.
 */
export function regionCovering(
  points: readonly { latitude: number; longitude: number }[],
  options: { around?: { latitude: number; longitude: number } | null; reach?: number; minSpan?: number } = {},
): MapRegion | null {
  const { around = null, reach = 1.5, minSpan = 0.03 } = options;
  const near = around
    ? points.filter(
        (p) => Math.abs(p.latitude - around.latitude) <= reach && Math.abs(p.longitude - around.longitude) <= reach,
      )
    : points;
  const framed = near.length ? near : points;
  if (!framed.length) return null;
  let south = Infinity;
  let north = -Infinity;
  let west = Infinity;
  let east = -Infinity;
  for (const p of framed) {
    south = Math.min(south, p.latitude);
    north = Math.max(north, p.latitude);
    west = Math.min(west, p.longitude);
    east = Math.max(east, p.longitude);
  }
  // A third again as wide as the points, so pins and their labels clear the edges.
  const MARGIN = 1.35;
  return {
    latitude: (south + north) / 2,
    longitude: (west + east) / 2,
    latitudeDelta: Math.max((north - south) * MARGIN, minSpan),
    longitudeDelta: Math.max((east - west) * MARGIN, minSpan),
  };
}

// ---------- the camera, and flying it ----------

/**
 * Where the map's camera is: the point it looks at, and how close. `zoom` is
 * Google Maps' own: at zoom z the whole world is 256 × 2^z points wide, so one
 * step in doubles the scale.
 */
export type MapCamera = { latitude: number; longitude: number; zoom: number };

/** Points measured in from each edge of the map. */
export type MapInsets = { top: number; right: number; bottom: number; left: number };

/**
 * The map as it sits on screen, in points: its size, and the padding it has
 * been given. A map draws its camera's point in the middle of what its padding
 * leaves.
 */
export type MapFrame = { width: number; height: number; padding: MapInsets };

const TILE = 256;
/** As far out and as far in as a camera is asked to go. */
const MIN_ZOOM = 2;
const MAX_ZOOM = 20;
/** Where the map's projection stops, short of the poles. */
const MAX_LATITUDE = 85.05113;

// The map's projection (Web Mercator), with the whole world as a square one unit a side:
// x runs east from 0 at 180°W, y runs south from 0 at the top.
const worldX = (longitude: number) => (longitude + 180) / 360;
const worldY = (latitude: number) => {
  const sin = Math.sin((clamp(latitude, -MAX_LATITUDE, MAX_LATITUDE) * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
};
const longitudeAt = (x: number) => ((((x % 1) + 1) % 1) * 360) - 180;
const latitudeAt = (y: number) => (Math.atan(Math.sinh((0.5 - y) * 2 * Math.PI)) * 180) / Math.PI;

/**
 * The camera that shows a region in one part of the map: as close as it can be
 * with the whole region inside `clear`, and with the region in the middle of
 * it. `clear` is that part, as insets from the map's edges; left out, it is
 * what the map's own padding leaves, which is the camera the map itself would
 * choose for the region.
 *
 * It is for when something covers more of the map than its padding says (a
 * drawer drawn up over its foot): the region is framed in what can still be
 * seen, without the padding being changed. Changing a map's padding moves the
 * map at once, with a jump.
 */
export function cameraShowing(region: MapRegion, frame: MapFrame, clear: MapInsets = frame.padding): MapCamera {
  const width = Math.max(1, frame.width - clear.left - clear.right);
  const height = Math.max(1, frame.height - clear.top - clear.bottom);
  const north = worldY(region.latitude + Math.abs(region.latitudeDelta) / 2);
  const south = worldY(region.latitude - Math.abs(region.latitudeDelta) / 2);
  // How much of the world the region takes each way; never nothing, which no zoom would fit.
  const across = Math.max(Math.abs(region.longitudeDelta) / 360, 1e-9);
  const down = Math.max(south - north, 1e-9);
  const zoom = clamp(
    Math.min(Math.log2(width / (TILE * across)), Math.log2(height / (TILE * down))),
    MIN_ZOOM,
    MAX_ZOOM,
  );
  const world = TILE * 2 ** zoom;
  // The map puts the camera's point in the middle of its padding; the region belongs in the
  // middle of `clear`. The camera looks at whatever is that far from the region's middle.
  const { padding } = frame;
  const right = (padding.left + frame.width - padding.right) / 2 - (clear.left + frame.width - clear.right) / 2;
  const below = (padding.top + frame.height - padding.bottom) / 2 - (clear.top + frame.height - clear.bottom) / 2;
  return {
    latitude: latitudeAt((north + south) / 2 + below / world),
    longitude: longitudeAt(worldX(region.longitude) + right / world),
    zoom,
  };
}

/**
 * How far a flight draws back before it comes down: ρ in van Wijk and Nuij,
 * "Smooth and efficient zooming and panning" (2003). 1.42 is what the people in
 * their study preferred, and what Mapbox's `flyTo` uses unless told otherwise.
 */
const FLIGHT_CURVE = 1.42;
/** Flight lengths a second (Mapbox's `speed`). */
const FLIGHT_SPEED = 1.2;
const SHORTEST_FLIGHT_MS = 450;
const LONGEST_FLIGHT_MS = 1800;
/** A flight shorter than this is not worth making: the camera is as good as there. */
const NO_FLIGHT = 0.02;

/** A camera's way from one place to another. */
export type MapFlight = {
  /** How long the way is, in the paper's units; `flightMs` turns it into time. */
  length: number;
  /** The camera a share of the way along: 0 at the start, 1 at the end. */
  at: (share: number) => MapCamera;
};

/**
 * The way a camera flies from one place to another: it draws back until both
 * are in the picture, travels, and comes down on where it is going, in one
 * movement. Near by, that is a glide with hardly any drawing back; far off, it
 * rises high. This is the curve Mapbox's `flyTo` flies (van Wijk and Nuij's
 * shortest path through pan and zoom), which is how a map like Snap Map moves
 * to a place that has been searched for.
 *
 * `viewSpan` is the longer side of the map on screen, in points.
 */
export function flightBetween(from: MapCamera, to: MapCamera, viewSpan: number): MapFlight {
  const x0 = worldX(from.longitude);
  const y0 = worldY(from.latitude);
  let dx = worldX(to.longitude) - x0;
  // The short way round the world.
  if (dx > 0.5) dx -= 1;
  else if (dx < -0.5) dx += 1;
  const dy = worldY(to.latitude) - y0;

  // What the view spans at each end, and the ground between them, all in points at the scale
  // the flight starts at.
  const w0 = Math.max(1, viewSpan);
  const w1 = w0 / 2 ** (to.zoom - from.zoom);
  const u1 = Math.hypot(dx, dy) * TILE * 2 ** from.zoom;
  const rho = FLIGHT_CURVE;
  const rho2 = rho * rho;

  let length: number;
  /** How much wider the view is than at the start. */
  let widthAt: (s: number) => number;
  /** How much of the ground has been covered, 0 to 1. */
  let groundAt: (s: number) => number;

  if (u1 < 0.5) {
    // The same place, nearer or further: a zoom and nothing else.
    const out = w1 >= w0 ? 1 : -1;
    length = Math.abs(Math.log(w1 / w0)) / rho;
    widthAt = (s) => Math.exp(out * rho * s);
    groundAt = (s) => (length > 0 ? s / length : 1);
  } else {
    const r = (end: 0 | 1) => {
      const b = (w1 * w1 - w0 * w0 + (end ? -1 : 1) * rho2 * rho2 * u1 * u1) / (2 * (end ? w1 : w0) * rho2 * u1);
      // log(√(b² + 1) − b), written so that a long flight loses nothing to rounding.
      return -Math.asinh(b);
    };
    const r0 = r(0);
    length = (r(1) - r0) / rho;
    widthAt = (s) => Math.cosh(r0) / Math.cosh(r0 + rho * s);
    groundAt = (s) => (w0 * ((Math.cosh(r0) * Math.tanh(r0 + rho * s) - Math.sinh(r0)) / rho2)) / u1;
  }

  return {
    length,
    at: (share) => {
      const k = clamp(share, 0, 1);
      // The ends are exactly the cameras asked for, whatever the arithmetic makes of them.
      if (k === 0) return from;
      if (k === 1) return to;
      const s = k * length;
      const ground = groundAt(s);
      return {
        latitude: latitudeAt(y0 + dy * ground),
        longitude: longitudeAt(x0 + dx * ground),
        zoom: clamp(from.zoom - Math.log2(widthAt(s)), MIN_ZOOM, MAX_ZOOM),
      };
    },
  };
}

/**
 * How long a flight takes, in milliseconds: at Mapbox's pace, but never so
 * short that it snaps nor so long that it is waited for. 0 for a flight to
 * where the camera already is.
 */
export function flightMs(flight: Pick<MapFlight, 'length'>): number {
  if (!(flight.length > NO_FLIGHT)) return 0;
  return clamp(Math.round((flight.length / FLIGHT_SPEED) * 1000), SHORTEST_FLIGHT_MS, LONGEST_FLIGHT_MS);
}

/** The corners of a region, south-west then north-east: what a map is given to fit. */
export function cornersOf(region: MapRegion): [{ latitude: number; longitude: number }, { latitude: number; longitude: number }] {
  return [
    { latitude: region.latitude - region.latitudeDelta / 2, longitude: region.longitude - region.longitudeDelta / 2 },
    { latitude: region.latitude + region.latitudeDelta / 2, longitude: region.longitude + region.longitudeDelta / 2 },
  ];
}
