/**
 * Where the drawer over the map rests, and where it goes when it is let go
 * (`MapDrawer`).
 *
 * Plain arithmetic, marked as worklets so the drag can run it on the UI thread;
 * it runs the same on the JavaScript side, where it is tested.
 *
 * Everything is measured as how far the drawer is pushed down from all the way
 * up, in points: 0 is all the way up.
 */

/** The share of the screen's height the drawer takes at rest: half, so the map has the other half. */
export const DRAWER_REST = 0.5;
/** Room for the drawer's shadow, so none of it shows once it has gone down. */
const SHADOW_ROOM = 24;
/** Let go moving faster than this (points a second), the drawer goes the way it was thrown. */
export const DRAWER_THROW = 600;
/** Let go at rest below its half-way place, it closes once it is this share of the way down from there. */
const CLOSE_PAST = 0.4;

export type DrawerPlace = 'full' | 'half' | 'closed';

/** How far down the drawer is at half way, and when it has gone. */
export type DrawerPlaces = { half: number; closed: number };

/**
 * The drawer's places, from its own height all the way up and how much of the
 * screen it shows at rest (`rest`, measured up from the foot of the screen).
 * On a screen too short for that, half way is all the way up.
 */
export function drawerPlaces(height: number, rest: number): DrawerPlaces {
  'worklet';
  return { half: Math.max(0, height - rest), closed: height + SHADOW_ROOM };
}

/**
 * Where the drawer lands when it is let go.
 *
 *   - Thrown (faster than `DRAWER_THROW`): the next place that way, however
 *     little it has moved. One place a throw: thrown down from all the way up
 *     it stops half way, it does not close.
 *   - Otherwise: the place it is nearest. Closing takes a longer pull than
 *     that, since it ends the search.
 *
 * @param y      how far down it is now
 * @param speed  points a second, positive downwards
 */
export function drawerLanding(y: number, speed: number, places: DrawerPlaces): DrawerPlace {
  'worklet';
  const { half, closed } = places;
  if (speed <= -DRAWER_THROW) return y > half ? 'half' : 'full';
  if (speed >= DRAWER_THROW) return y < half ? 'half' : 'closed';
  if (y < half / 2) return 'full';
  if (y <= half + (closed - half) * CLOSE_PAST) return 'half';
  return 'closed';
}

/** How far down a place is. */
export function drawerOffset(place: DrawerPlace, places: DrawerPlaces): number {
  'worklet';
  return place === 'full' ? 0 : place === 'half' ? places.half : places.closed;
}
