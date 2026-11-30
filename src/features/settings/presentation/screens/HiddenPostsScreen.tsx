import { Image } from 'expo-image';
import { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';

import { useHiddenPost, useHiddenPostList } from '@features/home';
import {
  Button,
  EmptyState,
  SkeletonBlock,
  SkeletonPulse,
  Text,
  formatCardDay,
  formatClock,
} from '@shared/components';
import { haptics } from '@shared/feedback/haptics';
import { useFontScale } from '@shared/hooks/useFontScale';
import { useTheme } from '@shared/hooks/useTheme';
import { useTypeColors } from '@shared/theme/postTypeColors';

import { SettingsFrame } from '../components/SettingsFrame';
import { settingsCopy } from '../copy';

/**
 * Hidden posts: every post this account took out of its feed with "Hide post",
 * newest first, each with Unhide. Unhide puts the post back in the feed at
 * once, and its row leaves this list.
 *
 * The list lives on this phone (the API has no hiding yet, backend request
 * B13) and holds only ids, so each row asks for its own post (`GET /posts/:id`).
 * A post that can no longer be read (deleted, or outside the person's area)
 * says so and can still be taken off the list. Rows are shown a page at a
 * time, so a long list does not ask for every post at once.
 */
const PAGE = 20;
const THUMB = 56;

export function HiddenPostsScreen({
  onBack,
  onOpenPost,
}: {
  onBack: () => void;
  onOpenPost: (postId: string) => void;
}) {
  const copy = settingsCopy.hiddenPosts;
  const hidden = useHiddenPostList();
  const [shown, setShown] = useState(PAGE);
  const more = hidden.ids.length - shown;

  return (
    <SettingsFrame title={copy.title} onBack={onBack} centered={hidden.count !== null && hidden.ids.length === 0}>
      {hidden.count === null ? (
        <SkeletonPulse>
          <View style={{ gap: 12 }}>
            {[0, 1, 2].map((i) => (
              <SkeletonBlock key={i} height={THUMB + 20} radius={12} />
            ))}
          </View>
        </SkeletonPulse>
      ) : hidden.ids.length === 0 ? (
        <EmptyState icon="eye-off-outline" title={copy.emptyTitle} body={copy.emptyBody} />
      ) : (
        <View style={{ gap: 16 }}>
          <Text variant="bodySm" tone="muted">
            {copy.body}
          </Text>
          <View>
            {hidden.ids.slice(0, shown).map((id) => (
              <HiddenPostRow
                key={id}
                postId={id}
                onOpen={() => onOpenPost(id)}
                onUnhide={() => {
                  haptics.select();
                  hidden.unhide(id);
                }}
              />
            ))}
          </View>
          {more > 0 ? (
            <View style={{ alignItems: 'center' }}>
              <Button
                label={copy.showMore(Math.min(more, PAGE))}
                variant="secondary"
                size="sm"
                onPress={() => setShown((n) => n + PAGE)}
              />
            </View>
          ) : null}
        </View>
      )}
    </SettingsFrame>
  );
}

function HiddenPostRow({
  postId,
  onOpen,
  onUnhide,
}: {
  postId: string;
  onOpen: () => void;
  onUnhide: () => void;
}) {
  const theme = useTheme();
  const colors = useTypeColors();
  const copy = settingsCopy.hiddenPosts;
  const stacked = useFontScale() > 1.3;
  const { post, loading, gone, retry } = useHiddenPost(postId);

  const when = post ? [formatCardDay(post.startAt), formatClock(post.startAt)].filter(Boolean).join(', ') : '';
  const where = post?.placeName ?? post?.localityLabel ?? '';
  const line = [when, where].filter(Boolean).join(' · ');
  // A post that cannot be shown still has a row: it stays on the list until taken off.
  const title = post ? post.title : gone ? copy.goneTitle : copy.failedTitle;
  const body = post ? line : gone ? copy.goneBody : copy.failedBody;

  const about = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View
        style={{
          width: THUMB,
          height: THUMB,
          borderRadius: 10,
          overflow: 'hidden',
          backgroundColor: post ? colors[post.type].soft : theme.surfaceMuted,
        }}
      >
        {post?.imageUrl ? (
          <Image
            source={{ uri: post.imageUrl }}
            style={{ width: THUMB, height: THUMB }}
            contentFit="cover"
            transition={120}
            accessible={false}
          />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {post ? (
          <Text variant="labelXs" style={{ color: colors[post.type].softLabel }}>
            {copy.postType[post.type]}
          </Text>
        ) : null}
        <Text variant="labelMd" numberOfLines={2}>
          {title}
        </Text>
        {body ? (
          <Text variant="bodySm" tone="muted" numberOfLines={2}>
            {body}
          </Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <View
      style={{
        // At large text "Unhide" goes under the title (past the photo) instead of squeezing it.
        flexDirection: stacked ? 'column' : 'row',
        alignItems: stacked ? 'flex-start' : 'center',
        gap: stacked ? 8 : 12,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: theme.border,
      }}
    >
      <View style={stacked ? { alignSelf: 'stretch' } : { flex: 1 }}>
        {loading ? (
          <SkeletonPulse>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <SkeletonBlock width={THUMB} height={THUMB} radius={10} />
              <View style={{ flex: 1, gap: 8 }}>
                <SkeletonBlock height={14} radius={6} />
                <SkeletonBlock width="60%" height={12} radius={6} />
              </View>
            </View>
          </SkeletonPulse>
        ) : post ? (
          <TouchableOpacity
            activeOpacity={0.6}
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel={[copy.postType[post.type], post.title, line].filter(Boolean).join(', ')}
            accessibilityHint={copy.openHint}
          >
            {about}
          </TouchableOpacity>
        ) : gone ? (
          <View accessible accessibilityLabel={`${title}. ${body}`}>
            {about}
          </View>
        ) : (
          <TouchableOpacity
            activeOpacity={0.6}
            onPress={retry}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${body}`}
          >
            {about}
          </TouchableOpacity>
        )}
      </View>
      <View style={stacked ? { marginLeft: THUMB + 12 } : null}>
        <Button
          label={copy.unhide}
          variant="secondary"
          size="sm"
          onPress={onUnhide}
        />
      </View>
    </View>
  );
}
