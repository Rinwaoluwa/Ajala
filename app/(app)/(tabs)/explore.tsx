import { router } from 'expo-router';

import { ExploreScreen, exploreRoutes } from '@features/explore';
import { homeRoutes } from '@features/home';
import { tabBarCover, useTabReselects } from '@shared/components';

/**
 * The Explore tab: the map of activities around the person (API map §7).
 * Teleport opens Home's Travel picker, which owns teleporting; Explore only
 * asks for it when the map is past what a free reader's pins reach.
 */
export default function ExploreRoute() {
  // The Explore tab tapped while on Explore: the map back on where the person is.
  const toStart = useTabReselects('explore');
  return (
    <ExploreScreen
      toStartSignal={toStart}
      // A search's results drawer comes up over the foot of the screen, in front of the tab bar:
      // the bar gives way by how far up the drawer says it reaches.
      footCover={tabBarCover('explore')}
      onOpenPost={(id, type) => router.push({ pathname: exploreRoutes.post, params: type ? { id, type } : { id } })}
      onTeleport={() => router.push(homeRoutes.travel)}
    />
  );
}
