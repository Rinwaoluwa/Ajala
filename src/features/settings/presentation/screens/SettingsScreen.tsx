import { Alert, Linking } from 'react-native';

import { openInApp } from '@core/links/openInApp';
import { useSignOut } from '@features/auth';
import { useHiddenPostList } from '@features/home';
import { ListGroup, ListRow } from '@shared/components';
import { useAppearancePreference } from '@shared/state/appearance';

import { displayNameOf } from '../../domain/rules/settingsRules';
import { ProfileChip } from '../components/ProfileChip';
import { SettingsFrame } from '../components/SettingsFrame';
import { settingsCopy } from '../copy';
import { useAccount, useDrafts, useSupportLinks } from '../hooks/useSettingsData';
import type { SettingsDestination } from '../navigation/routes';
import { haptics } from '@shared/feedback/haptics';

/**
 * Settings (Figma Settings, light and dark): who is signed in, then ACCOUNT,
 * PREFERENCES and SUPPORT. The Drafts row counts `GET /me/posts?status=draft`;
 * Hidden posts counts the posts hidden from the feed on this phone;
 * Appearance shows the theme chosen on this phone. Log out asks first.
 */
export type SettingsScreenProps = {
  onBack: () => void;
  onNavigate: (to: SettingsDestination) => void;
  onOpenProfile: () => void;
};

export function SettingsScreen({ onBack, onNavigate, onOpenProfile }: SettingsScreenProps) {
  const copy = settingsCopy.hub;
  const account = useAccount();
  const drafts = useDrafts();
  const support = useSupportLinks();
  const signOut = useSignOut();

  const logOut = () => {
    haptics.warning();
    Alert.alert(copy.logOutConfirm, copy.logOutBody, [
      { text: copy.cancel, style: 'cancel' },
      { text: copy.logOut, style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  const help = () => {
    const links = support.data;
    if (!links) return;
    // The FAQ opens inside the app; if it cannot, the mail app is the way to reach support.
    void openInApp(links.faqUrl).catch(() => Linking.openURL(`mailto:${links.supportEmail}`));
  };

  return (
    <SettingsFrame title={copy.title} onBack={onBack}>
      <ProfileChip
        loading={account.isPending}
        name={account.data ? displayNameOf(account.data) : ''}
        handle={account.data?.handle}
        avatarUrl={account.data?.avatarUrl ?? null}
        onPress={account.data ? onOpenProfile : undefined}
        accessibilityLabel={copy.openProfile}
      />
      <ListGroup title={copy.account}>
        <ListRow
          title={copy.editProfile}
          subtitle={copy.editProfileBody}
          onPress={() => onNavigate('editProfile')}
        />
        <ListRow
          title={copy.accountSecurity}
          subtitle={copy.accountSecurityBody}
          onPress={() => onNavigate('account')}
        />
        <ListRow
          title={copy.drafts}
          subtitle={copy.draftsBody}
          value={drafts.drafts ? String(drafts.drafts.length) : undefined}
          onPress={() => onNavigate('drafts')}
        />
        <HiddenPostsRow onPress={() => onNavigate('hiddenPosts')} />
      </ListGroup>
      <ListGroup title={copy.preferences}>
        <ListRow
          title={copy.notifications}
          subtitle={copy.notificationsBody}
          onPress={() => onNavigate('notifications')}
        />
        <AppearanceRow onPress={() => onNavigate('appearance')} />
        <ListRow title={copy.privacy} subtitle={copy.privacyBody} onPress={() => onNavigate('privacy')} />
      </ListGroup>
      <ListGroup title={copy.support}>
        <ListRow title={copy.help} onPress={support.data ? help : undefined} />
        <ListRow title={copy.about} onPress={() => onNavigate('about')} />
        <ListRow title={copy.logOut} destructive onPress={logOut} />
      </ListGroup>
    </SettingsFrame>
  );
}

/**
 * The Hidden posts row, with how many there are at its right once the list is
 * read. The list is read here, in the row, so bringing a post back re-draws
 * this one row and not the whole of Settings.
 */
function HiddenPostsRow({ onPress }: { onPress: () => void }) {
  const copy = settingsCopy.hub;
  const hidden = useHiddenPostList();
  return (
    <ListRow
      title={copy.hiddenPosts}
      subtitle={copy.hiddenPostsBody}
      value={hidden.count ? String(hidden.count) : undefined}
      onPress={onPress}
    />
  );
}

/**
 * The Appearance row, with "System", "Light" or "Dark" at its right. The choice
 * is read here, in the row, so choosing a theme re-draws this one row and not
 * the whole of Settings (which sits, drawn, under the Appearance screen).
 */
function AppearanceRow({ onPress }: { onPress: () => void }) {
  const copy = settingsCopy.hub;
  const appearance = useAppearancePreference();
  return (
    <ListRow
      title={copy.appearance}
      subtitle={copy.appearanceBody}
      value={settingsCopy.appearance[appearance]}
      hideChevron
      onPress={onPress}
    />
  );
}
