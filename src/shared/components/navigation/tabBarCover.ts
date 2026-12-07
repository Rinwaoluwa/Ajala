import { makeMutable, type SharedValue } from 'react-native-reanimated';

/**
 * A page can bring something of its own up over the tab bar: Explore's results
 * drawer, which comes up from the foot of the screen with the map still in use
 * above it.
 *
 * A sheet goes in front of the bar, never behind it (Material: bottom sheets
 * "appear in front of the bottom navigation bar, temporarily covering it";
 * Apple's own sheets are presented over the tab bar; the Explore README has
 * the sources). But the bar floats over every page from the tabs' layout, so
 * nothing drawn inside a page can be in front of it. The page says how far up
 * from the foot of the screen its drawer reaches instead, and the bar steps
 * off the foot of the screen while that is as high as the bar's own top: the
 * drawer's surface is where the bar was, which is what being in front of it
 * looks like.
 *
 * It is said on the UI thread, where the drawer is moved, a frame at a time:
 * the bar gives way a frame after the drawer's edge reaches it, and is back a
 * frame after the edge is below it again, on the way down or under a finger.
 * Said from JavaScript (tried first, and timed in a dev build) the bar left
 * before the drawer had moved and was back a tenth of a second after it had
 * gone; and 1.6 s after, when React drew its return in one pass with the
 * screen's own redraw at the end of a search.
 *
 * One number for each tab, by its key: the tab's route hands its own to its
 * screen (`tabBarCover('explore')`), so a screen never needs to know which tab
 * it is shown in, and the bar reads the one for the page that is showing.
 * Turned to another page, the bar is there again; back on the first one, it is
 * covered as before.
 */

const covers = new Map<string, SharedValue<number>>();

/**
 * How far up from the foot of the screen something of this tab's page reaches,
 * in points: 0 with nothing there. The page keeps it; the tab bar reads it.
 */
export function tabBarCover(key: string): SharedValue<number> {
  let cover = covers.get(key);
  if (!cover) {
    cover = makeMutable(0);
    covers.set(key, cover);
  }
  return cover;
}
