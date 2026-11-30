import { BottomSheet, Column, Text as ExpoText, RNHostView } from '@expo/ui';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { useTheme } from '@shared/hooks/useTheme';
import { SCREEN_GUTTER, textStyles } from '@shared/theme';

import { nativeTextScaleCap } from '../ui/nativeTextScale';
import { Text } from '../ui/Text';

/**
 * A row's details, in the system's own bottom sheet: a heading, then every
 * value as a pill, wrapping onto as many lines as they take. For a row that
 * shows only what fits on its line ("Languages: English, French, …"), so the
 * row never has to grow. It only shows: there is nothing in it to press.
 *
 * Why a sheet: it is what both systems use for more about the thing just
 * tapped. It keeps the screen behind in view, is as tall as what it holds, and
 * is swiped or tapped away; an alert is for a decision, and a pushed screen is
 * too much for a short list.
 *
 * The sheet presents in its own view controller, so its heading is Expo UI
 * (SwiftUI / Compose), like `StatusSheet`. The pills are React Native,
 * inside `RNHostView`: neither system has a wrapping row to hand, and the app's
 * pills are drawn this way everywhere else. They are given the sheet's inner
 * width, and the host takes its height from them.
 *
 * `detail` null closes it. The last one shown stays drawn while it slides away.
 */

export type DetailSheetContent = {
  title: string;
  items: readonly string[];
};

export type DetailSheetProps = {
  detail: DetailSheetContent | null;
  onDismiss: () => void;
};

export function DetailSheet({ detail, onDismiss }: DetailSheetProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  // Keep the last detail on screen while the sheet slides away.
  const [last, setLast] = useState(detail);
  if (detail && detail !== last) setLast(detail);
  const shown = detail ?? last;
  const inner = width - SCREEN_GUTTER * 2;

  return (
    <BottomSheet
      isPresented={detail !== null}
      onDismiss={onDismiss}
      containerColor={theme.surface}
      contentPadding={{ top: SCREEN_GUTTER, left: SCREEN_GUTTER, right: SCREEN_GUTTER, bottom: SCREEN_GUTTER }}
    >
      <Column alignment="start" spacing={0}>
        <ExpoText
          modifiers={nativeTextScaleCap()}
          style={{ paddingBottom: 12 }}
          textStyle={{
            fontFamily: textStyles.headingMd.fontFamily,
            fontSize: textStyles.headingMd.fontSize,
            lineHeight: textStyles.headingMd.lineHeight,
            fontWeight: '600',
            color: theme.foreground,
          }}
        >
          {shown?.title ?? ''}
        </ExpoText>
        {shown ? (
          <RNHostView matchContents>
            <View
              accessible
              accessibilityLabel={shown.items.join(', ')}
              style={{ width: inner, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
            >
              {shown.items.map((item, i) => (
                <View
                  // Two entries can share a name; the position keeps their keys apart.
                  key={`${i}-${item}`}
                  style={{
                    maxWidth: '100%',
                    borderRadius: 999,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    backgroundColor: theme.chipFill,
                  }}
                >
                  <Text variant="bodySm" style={{ color: theme.chipForeground }}>
                    {item}
                  </Text>
                </View>
              ))}
            </View>
          </RNHostView>
        ) : null}
      </Column>
    </BottomSheet>
  );
}
