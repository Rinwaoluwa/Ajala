import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { haptics } from '@shared/feedback/haptics';
import { Illustration, Sheet, Text, type IllustrationName } from '@shared/components';
import { useTheme } from '@shared/hooks/useTheme';
import { palette } from '@shared/theme';

import { POST_KINDS, type PostKind } from '../../domain/postKinds';
import { KIND_ART } from '../kindArt';

/**
 * "Create something" (Figma modal, light and dark): four cards — Meetup, Event,
 * Plan, Group activity — each with its art, a title and a line.
 *
 * Each card shows its art in colour (the supplied `assets/icons/colored_*.svg`,
 * as the "More" modal draws them). A card answers the finger at once: it is
 * the design's chosen card, pale mint with a teal edge, from the moment it is
 * touched. The choice is reported the moment it is tapped, with no radio to
 * tick and no pause before the wizard opens, and the card stays chosen while
 * the sheet leaves.
 *
 * The chosen look is put on whole, not faded in (product, 30 Nov): a tap is
 * shorter than a fade, so the card only ever got part of the way there and
 * back, a wash of mint that read as the card going see-through.
 *
 * One showing reports one choice: once a card is chosen the others no longer
 * answer, so a second tap while the sheet closes cannot open a second wizard.
 * The next showing starts with nothing chosen.
 */

export type CreateSomethingSheetProps = {
  isPresented: boolean;
  onDismiss: () => void;
  onChoose: (kind: PostKind) => void;
  /**
   * Kinds that need Travel Pro (a Plan): their card carries a PRO tag. Choosing
   * one is still reported; the caller decides whether it opens the wizard or
   * the paywall.
   */
  proOnly?: readonly PostKind[];
};

export function CreateSomethingSheet({ isPresented, onDismiss, onChoose, proOnly = [] }: CreateSomethingSheetProps) {
  // The card tapped in this showing: it keeps its chosen look while the sheet closes.
  const [chosen, setChosen] = useState<PostKind | null>(null);
  // A new showing starts with nothing chosen (the sheet itself stays mounted between them).
  const [wasPresented, setWasPresented] = useState(isPresented);
  if (wasPresented !== isPresented) {
    setWasPresented(isPresented);
    if (isPresented) setChosen(null);
  }

  return (
    <Sheet isPresented={isPresented} title="Create something" onDismiss={onDismiss}>
      <View style={{ gap: 12 }}>
        {POST_KINDS.map((option) => (
          <KindCard
            key={option.kind}
            title={option.title}
            body={option.body}
            art={KIND_ART[option.kind]}
            pro={proOnly.includes(option.kind)}
            chosen={chosen === option.kind}
            // One choice a showing: the rest stop answering once one is made.
            disabled={chosen !== null}
            onPress={() => {
              haptics.select();
              setChosen(option.kind);
              onChoose(option.kind);
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}

/** The card's edge: a little heavier when chosen, as the design draws it. */
const EDGE = 1.5;
const EDGE_CHOSEN = 2;
const PAD_X = 16;
const PAD_Y = 14;

function KindCard({
  title,
  body,
  art,
  pro,
  chosen,
  disabled,
  onPress,
}: {
  title: string;
  body: string;
  art: { name: IllustrationName; width: number };
  pro: boolean;
  /** Tapped in this showing: it stays lit while the sheet closes. */
  chosen: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={pro ? `${title}. ${body}. Travel Pro` : `${title}. ${body}`}
    >
      {({ pressed }) => {
        // Under the finger, or the one chosen: the design's chosen card, whole and at once.
        const lit = pressed || chosen;
        const edge = lit ? EDGE_CHOSEN : EDGE;
        return (
          <View
            style={{
              minHeight: 76,
              borderRadius: 16,
              borderWidth: edge,
              borderColor: lit ? theme.selectedForeground : theme.border,
              backgroundColor: lit ? theme.selectedFill : theme.card,
              flexDirection: 'row',
              alignItems: 'center',
              // Less the edge, so what is inside does not move when the edge thickens.
              paddingHorizontal: PAD_X - edge,
              paddingVertical: PAD_Y - edge,
              gap: 16,
            }}
          >
            <View style={{ width: 48, alignItems: 'center' }}>
              <Illustration name={art.name} width={art.width} active />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {/* The chosen fill is pale in both schemes, so its words are ink on it in both. */}
                <Text variant="headingSm" style={lit ? { color: palette.ink } : null}>
                  {title}
                </Text>
                {pro ? (
                  <View
                    style={{ backgroundColor: theme.accent, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 }}
                  >
                    <Text variant="labelXs" style={{ color: theme.accentForeground }}>
                      PRO
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text variant="bodySm" tone="muted" style={lit ? { color: palette.inkSecondary } : null}>
                {body}
              </Text>
            </View>
          </View>
        );
      }}
    </Pressable>
  );
}
