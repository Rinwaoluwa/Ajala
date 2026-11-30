import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, TouchableOpacity, View, type ScrollView } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import {
  Button,
  Chip,
  ChipGroup,
  EmojiBadge,
  Host,
  icons,
  LoadingRing,
  NativeIcon,
  NativeSpinner,
  SkeletonBlock,
  SkeletonPulse,
  SortableGrid,
  SuccessSheet,
  Text,
  TextArea,
  TextField,
  TextLink,
} from '@shared/components';
import { useTheme } from '@shared/hooks/useTheme';
import { palette } from '@shared/theme';

import type { Account, AccountPlace, ProfilePhoto } from '../../domain/entities/Settings';
import {
  BIO_MAX,
  FAVOURITE_DESTINATIONS_MAX,
  HANDLE_MAX,
  INTERESTS_MAX,
  LANGUAGES_MAX,
  PHOTOS_MAX,
  POPULAR_DESTINATION_SEARCHES,
  TRAVEL_STYLES_MAX,
} from '../../domain/rules/settingsRules';
import { LANGUAGES, languageName } from '../../domain/rules/languages';
import { TRAVEL_STYLES, travelStyleLabel } from '../../domain/rules/travelStyles';
import type { ProfileField, SettingsErrorCode } from '../../domain/entities/SettingsError';
import { LoadFailed } from '../components/LoadFailed';
import { ProfileChip } from '../components/ProfileChip';
import { SettingsFrame } from '../components/SettingsFrame';
import { settingsCopy, settingsErrors } from '../copy';
import { useEditProfile, type EditProfileViewModel } from '../hooks/useEditProfile';
import { useAccount } from '../hooks/useSettingsData';
import { haptics } from '@shared/feedback/haptics';

/**
 * Edit profile (Figma, light and dark): the photo card ("Change photo", saved at
 * once), the gallery (up to six photos, each saved or removed at once), Display
 * name, Username (checked as you type), Current city (from the
 * phone's location, not editable), Social links ("Add More"), Bio, Languages spoken, Travel style
 * (up to 10 of the API's 36), Favourite destinations (up to 10 Google
 * cities, searched, with a few well-known cities as quick searches) and
 * Interests (3 to 8 of the server's list), each behind "Manage". A city search
 * Google cannot answer says "Place search isn't available right now".
 * Save sends only what changed; leaving with unsaved changes asks first.
 *
 * A list of chips shows a loader while it is laid out (`ChipsLoading`), so
 * opening "Manage" answers at once. A save that is refused says which part to
 * fix by the Save button, marks that part in red with what to do about it, and
 * scrolls to it.
 *
 * A read that fails after the account was seen once keeps showing that copy:
 * the failure only shows when there is nothing to draw.
 */
export function EditProfileScreen({ onBack }: { onBack: () => void }) {
  const account = useAccount();
  if (!account.data && account.isError) {
    return (
      <SettingsFrame title={settingsCopy.edit.title} onBack={onBack}>
        <LoadFailed onRetry={() => void account.refetch()} />
      </SettingsFrame>
    );
  }
  if (!account.data) {
    return (
      <SettingsFrame title={settingsCopy.edit.title} onBack={onBack}>
        <SkeletonPulse>
          <View style={{ gap: 20 }}>
            <SkeletonBlock width={230} height={84} radius={16} />
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} height={58} radius={8} />
            ))}
          </View>
        </SkeletonPulse>
      </SettingsFrame>
    );
  }
  return <EditProfileForm account={account.data} onBack={onBack} />;
}

function EditProfileForm({ account, onBack }: { account: Account; onBack: () => void }) {
  const copy = settingsCopy.edit;
  const vm = useEditProfile(account);
  const reduceMotion = useReducedMotion();

  // Where each part of the form sits, so a refused save can bring its part into view.
  const scroll = useRef<ScrollView>(null);
  const tops = useRef<Partial<Record<ProfileField, number>>>({});
  const part = (field: ProfileField, children: ReactNode) => (
    <View
      onLayout={(e) => {
        tops.current[field] = e.nativeEvent.layout.y;
      }}
    >
      {children}
    </View>
  );
  const { firstRefused, refusedAt } = vm;
  useEffect(() => {
    if (!firstRefused || !refusedAt) return;
    const y = tops.current[firstRefused];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: !reduceMotion });
  }, [firstRefused, refusedAt, reduceMotion]);

  const leave = () => {
    if (!vm.dirty || vm.saved) return onBack();
    haptics.warning();
    Alert.alert(copy.discardTitle, undefined, [
      { text: copy.keepEditing, style: 'cancel' },
      { text: copy.discard, style: 'destructive', onPress: onBack },
    ]);
  };

  return (
    <SettingsFrame
      title={copy.title}
      onBack={leave}
      scrollRef={scroll}
      footer={
        <View style={{ gap: 10 }}>
          {/* By the button, where it is seen wherever the form is scrolled to. */}
          {vm.saveError ? (
            <Text variant="bodySm" tone="destructive" accessibilityRole="alert" accessibilityLiveRegion="polite">
              {vm.saveError}
            </Text>
          ) : null}
          <Button
            label={copy.save}
            size="lg"
            fullWidth
            disabled={!vm.canSave}
            loading={vm.saving}
            onPress={vm.save}
          />
        </View>
      }
    >
      <View style={{ gap: 6 }}>
        <View>
          <ProfileChip
            name={copy.photo}
            avatarName={account.firstName}
            avatarUrl={vm.photoUri}
            subtitle={copy.changePhoto}
            onPress={vm.uploadingPhoto ? undefined : vm.choosePhoto}
            accessibilityLabel={copy.changePhoto}
          />
          {vm.uploadingPhoto ? (
            <View style={{ position: 'absolute', left: 34, top: 34 }} pointerEvents="none">
              <Host matchContents>
                <NativeSpinner size={16} color="#FFFFFF" />
              </Host>
            </View>
          ) : null}
        </View>
        {vm.photoError ? (
          <Text variant="bodyXs" tone="destructive" accessibilityLiveRegion="polite">
            {settingsErrors[vm.photoError]}
          </Text>
        ) : null}
      </View>

      <GallerySection vm={vm} />

      {part(
        'displayName',
        <TextField
          label={copy.displayName}
          defaultValue={vm.displayName}
          onChangeText={vm.setDisplayName}
          autoCapitalize="words"
          autoComplete="name"
          error={vm.nameError ?? vm.fieldErrors.displayName}
        />,
      )}
      {part('handle', <UsernameField vm={vm} />)}
      <CityPicker vm={vm} />
      {part('instagram', <SocialLinksFields vm={vm} />)}
      {part(
        'bio',
        <TextArea
          label={copy.bio}
          placeholder={copy.bioPlaceholder}
          defaultValue={vm.bio}
          onChangeText={vm.setBio}
          maxLength={BIO_MAX}
          lines={3}
          error={vm.fieldErrors.bio}
          helper={`${vm.bio.length}/${BIO_MAX}`}
        />,
      )}
      {part('interests', <InterestsSection vm={vm} />)}
      {part('languages', <LanguagesSection vm={vm} />)}
      {part('travelStyles', <TravelStyleSection vm={vm} />)}
      {part('favourites', <FavouritesSection vm={vm} />)}

      {/* Saved: celebrated with confetti (`SuccessSheet`). */}
      <SuccessSheet
        isPresented={vm.saved}
        art={
          <Host matchContents pointerEvents="none" ignoreSafeArea="all">
            <NativeIcon source={icons.checkCircle} size={28} color={palette.success} />
          </Host>
        }
        title={copy.saved}
        message={copy.savedBody}
        actionLabel={settingsCopy.ok}
        onAction={onBack}
        celebrate
      />
    </SettingsFrame>
  );
}

function UsernameField({ vm }: { vm: EditProfileViewModel }) {
  const theme = useTheme();
  const copy = settingsCopy.edit;
  const errors: Record<string, string> = {
    taken: copy.usernameTaken,
    handleTaken: copy.usernameTaken,
    format: copy.usernameFormat,
    reserved: copy.usernameReserved,
    // The date only when the server sent one; the spec no longer promises it.
    handleCooldown: vm.cooldownUntil
      ? copy.cooldownUntil(
          new Date(vm.cooldownUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }),
        )
      : settingsErrors.handleCooldown,
  };
  return (
    <TextField
      label={copy.username}
      defaultValue={vm.handle}
      onChangeText={vm.setHandle}
      prefix="@"
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="username"
      maxLength={HANDLE_MAX + 1}
      error={vm.handleError ? errors[vm.handleError] : (vm.fieldErrors.handle ?? null)}
      helper={
        vm.handleStatus === 'checking'
          ? copy.usernameChecking
          : vm.handleStatus === 'available'
            ? copy.usernameAvailable
            : vm.handleStatus === 'checkFailed'
              ? copy.usernameCheckFailed
              : null
      }
      trailing={
        vm.handleStatus === 'checking' ? (
          <NativeSpinner size={14} color={theme.muted} />
        ) : vm.handleStatus === 'available' ? (
          <NativeIcon source={icons.checkCircle} size={16} color={theme.success} />
        ) : undefined
      }
    />
  );
}

/**
 * The gallery (spec §2.4, up to six): square thumbnails three to a row, each
 * with a small ✕ (asked first), and an "Add photo" tile while there is room.
 * Each photo is saved or removed at once; a tile spins while its upload runs.
 *
 * Hold a photo and drag it to change the order (`PUT /me/photos/order`): the
 * first is the one travellers see first. Saved as soon as it is dropped.
 */
function GallerySection({ vm }: { vm: EditProfileViewModel }) {
  const theme = useTheme();
  const copy = settingsCopy.edit;
  const confirmRemove = (photo: ProfilePhoto) => {
    haptics.warning();
    Alert.alert(copy.removePhotoTitle, copy.removePhotoBody, [
      { text: copy.keepPhoto, style: 'cancel' },
      { text: copy.removePhotoConfirm, style: 'destructive', onPress: () => vm.removePhoto(photo) },
    ]);
  };
  const tile = {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden' as const,
    backgroundColor: theme.skeleton,
  };
  // After the saved photos, which move: the uploads on their way, then the add tile.
  const fixed = [
    ...Array.from({ length: vm.uploadingPhotos }, (_, i) => (
      <View key={`up-${i}`} style={[tile, { alignItems: 'center', justifyContent: 'center' }]}>
        <Host matchContents>
          <NativeSpinner size={18} color={theme.muted} />
        </Host>
      </View>
    )),
    ...(vm.photos.length + vm.uploadingPhotos < PHOTOS_MAX
      ? [
          <TouchableOpacity
            key="add"
            activeOpacity={0.7}
            onPress={vm.addPhotos}
            accessibilityRole="button"
            accessibilityLabel={copy.addPhoto}
            style={[
              tile,
              {
                backgroundColor: theme.chipFill,
                borderWidth: 1,
                borderColor: theme.controlBorder,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              },
            ]}
          >
            <Host matchContents pointerEvents="none" ignoreSafeArea="all">
              <NativeIcon source={icons.add} size={18} color={theme.primary} />
            </Host>
            <Text variant="bodyXs" tone="primary">
              {copy.addPhoto}
            </Text>
          </TouchableOpacity>,
        ]
      : []),
  ];

  return (
    <View style={{ gap: 10 }}>
      <Text variant="labelXs" tone="muted">
        {`${copy.photos} · ${copy.pickedCount(vm.photos.length, PHOTOS_MAX)}`}
      </Text>
      <SortableGrid
        items={vm.photos}
        keyOf={(p) => p.id}
        columns={3}
        gap={8}
        cellHeight={(w) => w}
        onMove={vm.movePhoto}
        disabled={!vm.canReorder}
        itemLabel={(i) => copy.photoItem(i + 1)}
        footer={fixed}
        renderItem={(photo, index) => (
          <View style={tile} accessible accessibilityLabel={copy.photoItem(index + 1)}>
            <Image source={{ uri: photo.thumbUrl }} style={{ flex: 1 }} contentFit="cover" transition={200} />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 6,
                left: 6,
                minWidth: 22,
                height: 22,
                paddingHorizontal: 5,
                borderRadius: 11,
                backgroundColor: 'rgba(0,0,0,0.55)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="bodyXs" maxFontSizeMultiplier={1.3} style={{ color: '#FFFFFF' }}>
                {index + 1}
              </Text>
            </View>
            {vm.removingPhotoId === photo.id ? (
              <View
                style={{
                  position: 'absolute',
                  inset: 0,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(0,0,0,0.35)',
                }}
              >
                <Host matchContents>
                  <NativeSpinner size={18} color="#FFFFFF" />
                </Host>
              </View>
            ) : (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => confirmRemove(photo)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={copy.removePhoto}
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: 'rgba(0,0,0,0.55)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Host matchContents pointerEvents="none" ignoreSafeArea="all">
                  <NativeIcon source={icons.close} size={11} color="#FFFFFF" />
                </Host>
              </TouchableOpacity>
            )}
          </View>
        )}
      />
      <Text variant="bodyXs" tone="muted">
        {vm.photos.length > 1 ? copy.photosReorderHelper(PHOTOS_MAX) : copy.photosHelper(PHOTOS_MAX)}
      </Text>
      {vm.galleryError ? (
        <Text variant="bodyXs" tone="destructive" accessibilityLiveRegion="polite">
          {settingsErrors[vm.galleryError]}
        </Text>
      ) : null}
    </View>
  );
}


/**
 * Interests (`PATCH /me { interestIds }`, 3–8 of `GET /interests`): the chosen
 * ones as chips, and behind "Manage" the whole list to pick from. One or two
 * chosen cannot be saved; the line under says so.
 */
function InterestsSection({ vm }: { vm: EditProfileViewModel }) {
  const copy = settingsCopy.edit;
  const { managing, listed, open, toggle } = useManaging();
  const chosen = (vm.allInterests ?? []).filter((i) => vm.interestIds.includes(i.id));
  return (
    <Section error={vm.fieldErrors.interests}>
      <SectionHeader
        title={copy.interests}
        managing={managing}
        onToggle={toggle}
        count={copy.pickedCount(vm.interestIds.length, INTERESTS_MAX)}
      />
      {vm.interestsLoading ? (
        <ChipsLoading what="interests" />
      ) : vm.interestsFailed && !vm.allInterests ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 }}>
          <Text variant="bodySm" tone="muted">
            {copy.interestsLoadFailed}
          </Text>
          <TextLink label={copy.retry} onPress={vm.retryInterests} emphasis="plain" />
        </View>
      ) : managing ? (
        <ChipGroup key="all" gap={8} rowGap={10} loading={!listed} placeholder={<ChipsLoading what="interests" />}>
          {(listed ? (vm.allInterests ?? []) : []).map((interest) => {
              const selected = vm.interestIds.includes(interest.id);
              return (
                <Chip
                  key={interest.id}
                  label={interest.name}
                  leading={<EmojiBadge emoji={interest.emoji} />}
                  selected={selected}
                  disabled={vm.interestsFull && !selected}
                  onPress={() => vm.toggleInterest(interest.id)}
                />
              );
            })}
        </ChipGroup>
      ) : chosen.length ? (
        <ChipGroup key="chosen" gap={8} rowGap={10} placeholder={<ChipsLoading what="interests" />}>
          {chosen.map((interest) => (
            <Chip
              key={interest.id}
              label={interest.name}
              leading={<EmojiBadge emoji={interest.emoji} />}
              selected={false}
              onPress={open}
            />
          ))}
        </ChipGroup>
      ) : (
        <Text variant="bodySm" tone="muted">
          {copy.noInterests}
        </Text>
      )}
      {!vm.interestsOk && !vm.fieldErrors.interests ? (
        <Text variant="bodyXs" tone="destructive" accessibilityLiveRegion="polite">
          {copy.interestsRule}
        </Text>
      ) : null}
    </Section>
  );
}

/**
 * "Current city", read-only: always where the phone is (looked up on open), so
 * there is nothing to search. Without location it keeps the saved city; with
 * neither it says location is off, and offers Settings when only they can turn it on.
 */
function CityPicker({ vm }: { vm: EditProfileViewModel }) {
  const theme = useTheme();
  const copy = settingsCopy.edit;
  return (
    <View style={{ gap: 8 }}>
      <Text variant="labelMd">{copy.currentCity}</Text>
      <View
        accessible
        accessibilityLabel={`${copy.currentCity}: ${vm.city?.label ?? copy.cityUnknown}`}
        style={{
          minHeight: 48,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: theme.controlBorder,
          backgroundColor: theme.chipFill,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}
      >
        {/* The box is pale in both schemes (chipFill), so its text stays ink, as in setup's
            CityField: the scheme's own text colour is light on dark and vanished here. */}
        <Host matchContents pointerEvents="none" ignoreSafeArea="all">
          <NativeIcon source={icons.location} size={16} color={palette.inkSecondary} />
        </Host>
        <Text variant="bodySm" style={{ flex: 1, color: vm.city ? palette.ink : palette.inkSecondary }}>
          {vm.city?.label ?? (vm.cityDetecting ? copy.cityDetecting : copy.cityUnknown)}
        </Text>
        {vm.cityDetecting ? (
          <Host matchContents>
            <NativeSpinner size={14} color={palette.inkSecondary} />
          </Host>
        ) : vm.cityDetected ? (
          <Text variant="bodyXs" style={{ color: palette.inkSecondary }}>
            {copy.cityAutoDetected}
          </Text>
        ) : null}
      </View>
      {vm.cityNeedsLocation ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 }}>
          <Text variant="bodyXs" tone="muted">
            {copy.cityNeedsLocation}
          </Text>
          {vm.cityBlocked ? (
            <TextLink label={copy.cityOpenSettings} onPress={vm.openLocationSettings} emphasis="plain" />
          ) : null}
        </View>
      ) : (
        <Text variant="bodyXs" tone="muted">
          {copy.cityHelper}
        </Text>
      )}
    </View>
  );
}

function SocialLinksFields({ vm }: { vm: EditProfileViewModel }) {
  const copy = settingsCopy.edit;
  const [opened, setMore] = useState(Boolean(vm.links.tiktok || vm.links.website));
  // A refused TikTok or website is shown, not left behind "Add More".
  const more = opened || Boolean(vm.fieldErrors.tiktok || vm.fieldErrors.website);
  return (
    <Animated.View style={{ gap: 12 }}>
      <Text variant="labelXs" tone="muted">
        {copy.socialLinks}
      </Text>
      <TextField
        label={copy.instagram}
        labelHidden={!more}
        placeholder={more ? '@yourname' : copy.socialPlaceholder}
        defaultValue={vm.links.instagram ?? ''}
        onChangeText={vm.linkSetters.instagram}
        autoCapitalize="none"
        autoCorrect={false}
        error={vm.fieldErrors.instagram}
      />
      {more ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12 }}>
          <TextField
            label={copy.tiktok}
            placeholder="@yourname"
            defaultValue={vm.links.tiktok ?? ''}
            onChangeText={vm.linkSetters.tiktok}
            autoCapitalize="none"
            autoCorrect={false}
            error={vm.fieldErrors.tiktok}
          />
          <TextField
            label={copy.website}
            placeholder="https://"
            defaultValue={vm.links.website ?? ''}
            onChangeText={vm.linkSetters.website}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            error={vm.fieldErrors.website}
          />
        </Animated.View>
      ) : (
        <TextLink label={copy.addMore} onPress={() => setMore(true)} emphasis="plain" />
      )}
    </Animated.View>
  );
}

/**
 * A section of chips. When a save was refused over it, it gets a red edge and
 * the reason under its heading: the same marks a refused text field gets.
 */
function Section({ error, children }: { error?: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={[
        { gap: 10 },
        error ? { borderWidth: 1, borderColor: theme.destructive, borderRadius: 12, padding: 12 } : null,
      ]}
    >
      {children}
      {error ? (
        <Text variant="bodyXs" tone="destructive" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A chip's height: the loader's line is as tall. */
const CHIP_HEIGHT = 36;

/**
 * Shown in a list of chips' place while it is laid out: a ring and what is
 * coming, on one line as tall as a chip. It holds no room for the rows to
 * come: an empty box under the ring read as a gap in the page.
 */
function ChipsLoading({ what }: { what: keyof typeof settingsCopy.edit.loadingNames }) {
  const label = settingsCopy.edit.loadingChips(settingsCopy.edit.loadingNames[what]);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: CHIP_HEIGHT }}
    >
      <LoadingRing size={24} accessibilityLabel={label} />
      <Text variant="bodySm" tone="muted" style={{ flexShrink: 1 }}>
        {label}
      </Text>
    </View>
  );
}

/**
 * "Manage" for a long list of chips. Opening shows the loader in the same
 * frame as the tap; the list itself (dozens of chips, not instant on a slow
 * phone) is drawn in the next, `listed`, and takes the loader's place once it
 * is laid out.
 *
 * The whole list and the chosen few are two groups with a `key` each: in one
 * place in the tree React would hand the list the few's measurements, and it
 * showed on one line for a moment before finding its rows.
 */
function useManaging(onClose?: () => void) {
  const [managing, setManaging] = useState(false);
  const [listed, setListed] = useState(false);
  const open = () => {
    if (managing) return;
    setManaging(true);
    requestAnimationFrame(() => setListed(true));
  };
  const toggle = () => {
    if (!managing) return open();
    onClose?.();
    setManaging(false);
    setListed(false);
  };
  return { managing, listed, open, toggle };
}

/**
 * A section's label with "Manage" / "Done" at the right, and a count while
 * managing a capped list. Wraps rather than overlapping at large text sizes.
 */
function SectionHeader({
  title,
  managing,
  onToggle,
  count,
}: {
  title: string;
  managing: boolean;
  onToggle: () => void;
  count?: string;
}) {
  const copy = settingsCopy.edit;
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        columnGap: 12,
      }}
    >
      <Text variant="labelXs" tone="muted" style={{ flexShrink: 1 }}>
        {count && managing ? `${title} · ${count}` : title}
      </Text>
      <TextLink label={managing ? copy.done : copy.manage} onPress={onToggle} emphasis="plain" />
    </View>
  );
}

function LanguagesSection({ vm }: { vm: EditProfileViewModel }) {
  const copy = settingsCopy.edit;
  const { managing, listed, open, toggle } = useManaging();
  return (
    <Section error={vm.fieldErrors.languages}>
      <SectionHeader
        title={copy.languages}
        managing={managing}
        onToggle={toggle}
        count={copy.pickedCount(vm.languages.length, LANGUAGES_MAX)}
      />
      {managing ? (
        <ChipGroup key="all" loading={!listed} placeholder={<ChipsLoading what="languages" />}>
          {(listed ? LANGUAGES : []).map((l) => {
            const selected = vm.languages.includes(l.code);
            return (
              <Chip
                key={l.code}
                label={l.name}
                selected={selected}
                // Ten at most: the server refuses an eleventh.
                disabled={vm.languagesFull && !selected}
                onPress={() => vm.toggleLanguage(l.code)}
              />
            );
          })}
        </ChipGroup>
      ) : vm.languages.length ? (
        <ChipGroup key="chosen" placeholder={<ChipsLoading what="languages" />}>
          {vm.languages.map((code) => (
            <Chip key={code} label={languageName(code)} selected={false} onPress={open} />
          ))}
        </ChipGroup>
      ) : (
        <Text variant="bodySm" tone="muted">
          {copy.noLanguages}
        </Text>
      )}
    </Section>
  );
}

function TravelStyleSection({ vm }: { vm: EditProfileViewModel }) {
  const copy = settingsCopy.edit;
  const { managing, listed, open, toggle } = useManaging();
  return (
    <Section error={vm.fieldErrors.travelStyles}>
      <SectionHeader
        title={copy.travelStyle}
        managing={managing}
        onToggle={toggle}
        count={copy.pickedCount(vm.travelStyles.length, TRAVEL_STYLES_MAX)}
      />
      {managing ? (
        <ChipGroup key="all" loading={!listed} placeholder={<ChipsLoading what="travelStyles" />}>
          {(listed ? TRAVEL_STYLES : []).map((s) => {
              const selected = vm.travelStyles.includes(s.value);
              return (
                <Chip
                  key={s.value}
                  label={s.label}
                  selected={selected}
                  disabled={vm.travelStylesFull && !selected}
                  onPress={() => vm.toggleTravelStyle(s.value)}
                />
              );
            })}
        </ChipGroup>
      ) : vm.travelStyles.length ? (
        <ChipGroup key="chosen" placeholder={<ChipsLoading what="travelStyles" />}>
          {vm.travelStyles.map((style) => (
            <Chip key={style} label={travelStyleLabel(style)} selected={false} onPress={open} />
          ))}
        </ChipGroup>
      ) : (
        <Text variant="bodySm" tone="muted">
          {copy.noTravelStyles}
        </Text>
      )}
    </Section>
  );
}

/**
 * Favourite destinations: the chosen cities, and while managing, a Google
 * cities search plus a few well-known cities as quick searches (the API no
 * longer ranks popular cities). A quick search fills the field rather than
 * adding a guessed place, so the person still picks the real city. Tapping a
 * chosen city takes it out. Closing "Manage" ends the search session.
 */
function FavouritesSection({ vm }: { vm: EditProfileViewModel }) {
  const theme = useTheme();
  const copy = settingsCopy.edit;
  const { managing, open, toggle: toggleManaging } = useManaging(vm.closeDestinations);
  const chosen = (c: AccountPlace) => vm.favourites.some((f) => f.placeId === c.placeId);
  const chosenNames = new Set(vm.favourites.map((f) => f.name.toLowerCase()));
  const quickSearches = vm.favouritesFull
    ? []
    : POPULAR_DESTINATION_SEARCHES.filter((name) => !chosenNames.has(name.toLowerCase()));

  return (
    <Section error={vm.fieldErrors.favourites}>
      <SectionHeader
        title={copy.favouriteLocations}
        managing={managing}
        onToggle={toggleManaging}
        count={copy.pickedCount(vm.favourites.length, FAVOURITE_DESTINATIONS_MAX)}
      />
      {vm.favourites.length ? (
        <ChipGroup placeholder={<ChipsLoading what="favourites" />}>
          {vm.favourites.map((c) => (
            <Chip
              key={c.placeId}
              label={c.name}
              selected={managing}
              onPress={() => (managing ? vm.toggleFavourite(c) : open())}
            />
          ))}
        </ChipGroup>
      ) : managing ? null : (
        <Text variant="bodySm" tone="muted">
          {copy.noFavourites}
        </Text>
      )}
      {managing ? (
        <Animated.View entering={FadeIn.duration(180)} style={{ gap: 10 }}>
          <TextField
            key={vm.destField.key}
            defaultValue={vm.destField.text}
            label={copy.favouriteLocations}
            labelHidden
            placeholder={copy.destinationPlaceholder}
            onChangeText={vm.setDestQuery}
            autoCorrect={false}
            leading={<NativeIcon source={icons.search} size={16} color={theme.muted} />}
            // The spinner while searching; otherwise the × that empties the field.
            clearable
            trailing={vm.destSearching ? <NativeSpinner size={14} color={theme.muted} /> : undefined}
          />
          <SearchNote failure={vm.destFailure} noMatches={vm.destNoMatches} />
          {vm.destResults.length > 0 ? (
            <View
              style={{
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.card,
                overflow: 'hidden',
              }}
            >
              {vm.destResults.slice(0, 6).map((c, i) => {
                const picked = chosen(c);
                const blocked = vm.favouritesFull && !picked;
                return (
                  <TouchableOpacity
                    key={c.placeId}
                    activeOpacity={0.6}
                    disabled={blocked}
                    onPress={() => vm.toggleFavourite(c)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: picked, disabled: blocked }}
                    accessibilityLabel={c.label}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      paddingHorizontal: 12,
                      paddingVertical: 12,
                      borderTopWidth: i === 0 ? 0 : 1,
                      borderTopColor: theme.border,
                      opacity: blocked ? 0.4 : 1,
                    }}
                  >
                    <Text variant="bodySm" style={{ flex: 1 }}>
                      {c.label}
                    </Text>
                    {/* A native (SwiftUI) icon must sit in a Host: bare inside this row it crashed the
                        app the moment a city was picked. */}
                    {picked ? (
                      <Host matchContents pointerEvents="none">
                        <NativeIcon source={icons.checkCircle} size={16} color={theme.success} />
                      </Host>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}
          {quickSearches.length ? (
            <>
              <Text variant="labelXs" tone="muted">
                {copy.popular}
              </Text>
              <ChipGroup>
                {quickSearches.map((name) => (
                  <Chip
                    key={name}
                    label={name}
                    selected={false}
                    onPress={() => vm.searchDestination(name)}
                  />
                ))}
              </ChipGroup>
            </>
          ) : null}
        </Animated.View>
      ) : null}
    </Section>
  );
}

/** Under a city search: why it found nothing, when it found nothing. */
function SearchNote({ failure, noMatches }: { failure: SettingsErrorCode | null; noMatches: boolean }) {
  if (!failure && !noMatches) return null;
  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={{ marginTop: 6 }}>
      <Text variant="bodySm" tone="muted" accessibilityLiveRegion="polite">
        {failure ? settingsErrors[failure] : settingsCopy.edit.noCityMatches}
      </Text>
    </Animated.View>
  );
}
