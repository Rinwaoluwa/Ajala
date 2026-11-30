import type { ReactNode, RefObject } from 'react';
import { ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader, enterRise } from '@shared/components';
import { SCREEN_GUTTER } from '@shared/theme';

/**
 * Every Settings screen's frame (Figma Settings, Edit profile, Drafts…): "← Title"
 * at the top, then content that scrolls under it — long at large text sizes.
 * The content rises in once (`enterRise`). `footer` stays pinned above the
 * home indicator (a Save button). `centered` puts the content in the middle of
 * the space under the title: a screen that has only an empty state to show.
 */
export function SettingsFrame({
  title,
  onBack,
  children,
  footer,
  centered = false,
  scrollRef,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
  footer?: ReactNode;
  centered?: boolean;
  /** The scroll view, for a screen that takes the person to a part of itself (a refused field). */
  scrollRef?: RefObject<ScrollView | null>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Screen edges={['top']} padded={false}>
      <View style={{ paddingHorizontal: SCREEN_GUTTER, paddingTop: 8, paddingBottom: 8 }}>
        <ScreenHeader title={title} onBack={onBack} />
      </View>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: 16,
          paddingBottom: footer ? 24 : Math.max(insets.bottom, 16) + 24,
          gap: 28,
          ...(centered ? { flexGrow: 1 } : null),
        }}
      >
        <Animated.View
          entering={enterRise(40)}
          style={[{ gap: 28 }, centered ? { flexGrow: 1, justifyContent: 'center' } : null]}
        >
          {children}
        </Animated.View>
      </ScrollView>
      {footer ? (
        <View
          style={{
            paddingHorizontal: SCREEN_GUTTER,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
        >
          {footer}
        </View>
      ) : null}
    </Screen>
  );
}
