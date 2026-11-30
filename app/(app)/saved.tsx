import { router } from 'expo-router';

import { chatRoutes } from '@features/chat';
import { lockedPostPaywall } from '@features/payment';
import { SavedActivitiesScreen, profileRoutes } from '@features/profile';

/** Saved activities: the posts the person bookmarked. */
export default function SavedRoute() {
  return (
    <SavedActivitiesScreen
      onBack={() => router.back()}
      // A locked card (MOB-077) goes straight to the paywall, without asking for the post.
      onOpenPost={(id, lockReason) =>
        lockReason
          ? router.push(lockedPostPaywall(lockReason))
          : router.push({ pathname: '/(app)/post/[id]', params: { id: id } })
      }
      // The comment button: the same page, opened at its comments.
      onOpenComments={(post) =>
        router.push({
          pathname: '/(app)/post/[id]',
          params: { id: post.id, title: post.title, image: post.imageUrl ?? '', type: post.type, focus: 'comments' },
        })
      }
      // Whoever posted it: their profile from the card's head, a chat from its Message.
      onOpenProfile={(userId) => router.push({ pathname: profileRoutes.user, params: { id: userId } })}
      onMessage={(userId) => router.push({ pathname: chatRoutes.start, params: { userId } })}
      onExplore={() => router.navigate('/(app)/(tabs)/explore')}
    />
  );
}
