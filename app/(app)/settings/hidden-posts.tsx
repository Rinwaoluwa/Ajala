import { router } from 'expo-router';

import { HiddenPostsScreen } from '@features/settings';

/** Settings / Hidden posts: the posts taken out of the feed with "Hide post", each with Unhide. */
export default function HiddenPostsRoute() {
  return (
    <HiddenPostsScreen
      onBack={() => router.back()}
      onOpenPost={(id) => router.push({ pathname: '/(app)/post/[id]', params: { id } })}
    />
  );
}
