import { router } from 'expo-router';

import { useSignOut } from '@features/auth';
import { ProfileBasicsScreen, ProfileSetupGate, profileSetupRoutes } from '@features/profile';

/**
 * Setup is opened with a replace, so nothing sits behind this first step, and a
 * signed-in account with no profile is always sent back here. Back therefore
 * signs out; the layout then shows sign-in, where the account can carry on later.
 */
export default function ProfileBasicsRoute() {
  const signOut = useSignOut();
  return (
    <ProfileSetupGate>
      <ProfileBasicsScreen
        onBack={() => void signOut()}
        onContinue={() => router.push(profileSetupRoutes.travelStyle)}
      />
    </ProfileSetupGate>
  );
}
