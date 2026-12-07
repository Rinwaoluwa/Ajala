import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useFontScale } from '@shared/hooks/useFontScale';
import { useLocalMoney } from '@shared/hooks/useLocalMoney';
import { useTheme } from '@shared/hooks/useTheme';
import { formatMinor } from '@shared/money';
import { fontFamily, textStyles } from '@shared/theme';
import { useTypeColors, type TypeColorKey } from '@shared/theme/postTypeColors';

import { SkeletonBlock } from '../feedback/Skeleton';
import { CARD_PHOTOS_ASPECT } from '../media/cardPhotoFrame';
import { Text } from '../ui/Text';
import { formatCardLongDay, formatClock, placeLine, whenLine } from './formatPost';

/**
 * A post as a card in a list (Home design, 24 Nov): the home feed's posts and
 * the Explore list's, so a post looks the same wherever it is listed.
 *
 * It is a quick look, not the post (product, 24 Nov): what it is, what it
 * costs, when and where. The host's words are on the post's page, a tap away,
 * and not here.
 *
 * From the top: its photos when it has any (`photos`, a `CardPhotos`), who
 * posted it when the list says (`host`, a `PostHost`: product, 30 Nov) with
 * the type's tag straight after their name (over the title when there is no
 * host), the tag being in the type's own colour, the title, the price when it has one,
 * then when and where, each with a line to itself, and one action under them at
 * the end of its own line (`action`, Join). A card may close with a row of its own under a hairline
 * (`footer`: the feed's Comment, Share, Message and Save) and carry something
 * at its top right, level with the host, or with the tag when there is none
 * (`corner`: the feed's menu). With no photos it is
 * the same card without its head.
 *
 * The price is set heavy (the heading face at its boldest), so it is the first
 * thing found on the card after the title (product, 26 Nov).
 *
 * In a list that fills the screen (Home, Saved, Trips) the card is nearly as
 * wide as the screen: set in by `POST_CARD_INSET` each side, a small margin
 * that keeps its round corners and its edge clear of the screen's (product, 26
 * Nov: the screen's usual margin made it narrow, and none at all too wide).
 *
 * The price is the post's own, in its own currency ("₦5,000"). Read somewhere
 * that uses another, about what it comes to there follows it, quieter
 * ("≈ €3"): an estimate beside the real price, never instead of it. A post
 * with no price says nothing: no price is not the same as free (backend
 * answers C1).
 *
 * The whole card opens the post (`onPress`); what is in `photos`, `action`,
 * `corner` and `footer` keeps its own presses. It dips to 98% while pressed.
 *
 * When and where each have a line to themselves, under the title (product, 6
 * Dec, from a drawing of the card; they sat side by side before, with a
 * hairline between):
 *   - When is the day in full and the time after it, "Sunday, 6 December at
 *     5:00 PM"; the year is written only when it is not this one
 *     (`formatCardLongDay`).
 *   - Where is the post's place as it has it, in full: the place's name, then
 *     the city and country around it, "Lekki–Ikoyi Link Bridge, Lekki, Lagos,
 *     Nigeria" (`placeLine`). Nothing is shortened or worked out: the card
 *     named an area and its country's code before ("Yaba, NG"), and fell back
 *     to the code alone when that did not fit.
 *   - Neither is cut short. One too long for its line (a long place, larger
 *     text) runs on to the next, its glyph staying level with the first.
 *   - The action is under them, at the end of a line of its own.
 */

/** A price as the API sends it: in the currency's smallest unit (spec §1.5). */
export type PostListCardPrice = { amountCents: number; currency: string; exponent: number };

export type PostListCardProps = {
  type: Exclude<TypeColorKey, 'all'>;
  /** The type's name, as the screen writes it: "Meetup". */
  typeLabel: string;
  title: string;
  /** What it costs; null when the post has no price. */
  price?: PostListCardPrice | null;
  /** When it starts, as the API sends it; null for a post with no date. */
  startAt: string | null;
  /**
   * When, in the caller's words, in place of the start's day and time: a trip
   * over several days ("18–20 Oct"), or one that repeats ("6:00 PM · Weekly").
   * Written on one line, the time after the day.
   */
  when?: { day: string; time: string | null } | null;
  /**
   * Where: the place's name, and the city and country around it ("Lagos,
   * Nigeria"). Both are written, in full, on one line (`placeLine`).
   */
  placeName: string | null;
  localityLabel: string | null;
  /** Opens the post. */
  onPress: () => void;
  /** At the head of the card: its photos. */
  photos?: ReactNode;
  /** Who posted it (`PostHost`), with the type's tag after their name. It keeps its own press. */
  host?: ReactNode;
  /** Under when and where, at the end of a line of its own. One that draws nothing takes no room. */
  action?: ReactNode;
  /** At the top right, level with the type's tag. */
  corner?: ReactNode;
  /** Under a hairline at the card's foot. */
  footer?: ReactNode;
  /** The card's place among its neighbours (margins). */
  style?: StyleProp<ViewStyle>;
};

/** The corners of the app's list cards (the Explore list's photo cards have the same). */
const RADIUS = 14;
/** How far a card sits from each side of the screen, in a list that fills it. */
export const POST_CARD_INSET = 8;
const PADDING = 16;
/** The calendar and the pin: Ionicons' solid ones, as the design draws them (30 Nov), in the text's colour. */
const ICON = 20;
/** Between a glyph and its words. */
const ICON_GAP = 8;
/** Between when's line and where's. */
const FACTS_GAP = 6;
/** When and where are written in this (`Text`'s `bodySm`). */
const FACT_LINE = textStyles.bodySm.lineHeight;
/** How far the title grows with the text size (`Text`, `headingSm`): the price under it grows no further. */
const TITLE_MAX_SCALE = 1.5;
/** The price: the title's size in the heading face's heaviest weight, so it is found at a glance. */
const PRICE = { fontFamily: fontFamily.heading.extrabold, fontWeight: undefined } as const;

function PostListCardComponent({
  type,
  typeLabel,
  title,
  price = null,
  startAt,
  when = null,
  placeName,
  localityLabel,
  onPress,
  photos,
  host,
  action,
  corner,
  footer,
  style,
}: PostListCardProps) {
  const theme = useTheme();
  const colors = useTypeColors()[type];
  const reduceMotion = useReducedMotion();
  const scale = useFontScale();
  // Rates are asked for only by a card that has a price to work out.
  const money = useLocalMoney(Boolean(price));
  const cost = price ? formatMinor(price.amountCents, price.currency, price.exponent) : null;
  const costHere = money.equivalent(price);

  const pressed = useSharedValue(0);
  const dip = useAnimatedStyle(() => ({
    transform: reduceMotion ? [] : [{ scale: 1 - 0.02 * pressed.value }],
  }));
  const press = {
    onPress,
    onPressIn: () => pressed.set(withTiming(1, { duration: 90 })),
    onPressOut: () => pressed.set(withTiming(0, { duration: 160 })),
  };

  // When: the day and the time on one line. Where: the place as the post has it, in full.
  const whenText = when ? whenLine(when.day, when.time) : whenLine(formatCardLongDay(startAt), formatClock(startAt));
  const where = placeLine(placeName, localityLabel);
  // A line of the words at the person's text size: the glyph beside them is centred on the first.
  const factLine = Math.round(FACT_LINE * scale);

  // The type's tag: beside the host's name when the card says who posted it, else over the title.
  const tag = (
    <View
      style={{
        flexShrink: 0,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: colors.tag,
      }}
    >
      <Text variant="labelXs" numberOfLines={1} style={{ color: colors.softLabel }}>
        {typeLabel}
      </Text>
    </View>
  );

  return (
    <Animated.View
      // One native view, never flattened away: a route's zoom link (`Link.AppleZoom`) takes a
      // single native child to grow the post's page from.
      collapsable={false}
      style={[
        {
          borderRadius: RADIUS,
          borderWidth: 1,
          borderColor: theme.border,
          backgroundColor: theme.card,
          // The photos at its head take its corners.
          overflow: 'hidden',
        },
        style,
        dip,
      ]}
    >
      {photos}
      <View style={{ paddingHorizontal: PADDING, paddingTop: PADDING, paddingBottom: footer ? 0 : PADDING, gap: 12 }}>
        {/* What can be pressed is side by side for a screen reader: the post, then its action,
            and the corner and the foot. None is inside the post's own button, where it could
            not be reached. */}
        <View style={host ? { gap: 10 } : null}>
          {host ? (
            // Who posted it, and the type's tag straight after the name (product, 30 Nov: on a
            // line of its own it left a band of empty card). The name gives way, not the tag;
            // the corner's width is kept clear at the right.
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: corner ? 36 : 0 }}>
              <View style={{ flexShrink: 1 }}>{host}</View>
              {tag}
            </View>
          ) : null}
          <Pressable
            {...press}
            accessibilityRole="button"
            accessibilityLabel={[typeLabel, title, cost, costHere, whenText, where].filter(Boolean).join(', ')}
            style={{ gap: 6 }}
          >
            {host ? null : <View style={{ alignSelf: 'flex-start', marginBottom: 4 }}>{tag}</View>}
            <Text variant="headingSm" numberOfLines={2}>
              {title}
            </Text>
            {cost ? (
              // The estimate goes under the price when the two do not fit side by side. Neither
              // grows past what the title above may (a small heading stops at half again), or at
              // the largest text sizes the price would be the biggest thing on the card.
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
                <Text variant="headingSm" maxFontSizeMultiplier={TITLE_MAX_SCALE} style={PRICE}>
                  {cost}
                </Text>
                {costHere ? (
                  <Text variant="bodySm" tone="muted" maxFontSizeMultiplier={TITLE_MAX_SCALE}>
                    {costHere}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </Pressable>
          {corner ? (
            // Level with the host (or the tag, with none), clear of the title under it. Over the
            // button, so it takes its own touch.
            <View style={{ position: 'absolute', top: host ? -2 : -6, right: -8 }}>{corner}</View>
          ) : null}
        </View>

        {whenText || where || action ? (
          // A column that ends its children at the right: when and where are stretched across
          // it, and the action, a child of the column itself, sits at its end. An action that
          // draws nothing (Join, for someone the host turned away) is then no child at all, and
          // leaves no gap behind.
          <View style={{ gap: 12, alignItems: 'flex-end' }}>
            {/* When and where. Already read out with the post above, so not a second time here. */}
            {whenText || where ? (
              <Pressable
                {...press}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={{ alignSelf: 'stretch', gap: FACTS_GAP }}
              >
                {whenText ? (
                  <Fact icon="calendar" line={factLine}>
                    {whenText}
                  </Fact>
                ) : null}
                {where ? (
                  <Fact icon="location" line={factLine}>
                    {where}
                  </Fact>
                ) : null}
              </Pressable>
            ) : null}
            {action}
          </View>
        ) : null}

        {footer ? (
          <View>
            <View style={{ height: 1, backgroundColor: theme.border }} />
            {footer}
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

/**
 * One fact about the post, on a line of its own: a glyph (Ionicons' solid
 * calendar or pin, in the text's colour) and its words beside it. The words are
 * never cut short: too long for the line, they run on to the next. The glyph is
 * set in a box as tall as one line of them (`line`), so it stays level with the
 * first line however many there are, at any text size.
 */
function Fact({ icon, line, children }: { icon: 'calendar' | 'location'; line: number; children: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: ICON_GAP }}>
      <View style={{ height: line, justifyContent: 'center' }}>
        <Ionicons name={icon} size={ICON} color={theme.foreground} />
      </View>
      <Text variant="bodySm" style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

/** Memoised: a long list redraws only the card that changed. */
export const PostListCard = memo(PostListCardComponent);

/**
 * A list card in outline, for a list that is still loading: laid out as a real
 * one is, so nothing shifts when the posts land. `photo` gives it a head,
 * `footer` a foot, and `action` (on unless turned off) the pill under when and
 * where: a list whose cards have none (Trips) leaves it out. Put it inside a
 * `SkeletonPulse`, which makes the blocks breathe together and says "Loading"
 * once.
 */
export function PostListCardSkeleton({
  photo = false,
  footer = false,
  action = true,
  style,
}: {
  photo?: boolean;
  footer?: boolean;
  action?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          borderRadius: RADIUS,
          borderWidth: 1,
          borderColor: theme.border,
          backgroundColor: theme.card,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {photo ? (
        <View style={{ aspectRatio: CARD_PHOTOS_ASPECT }}>
          <SkeletonBlock width="100%" height="100%" radius={0} />
        </View>
      ) : null}
      <View style={{ paddingHorizontal: PADDING, paddingTop: PADDING, paddingBottom: footer ? 0 : PADDING }}>
        <SkeletonBlock width={64} height={24} radius={12} />
        <View style={{ marginTop: 12 }}>
          <SkeletonBlock width="72%" height={18} radius={6} />
        </View>
        {/* When and where, a line each, and the action under them at the end of its own. */}
        <View style={{ marginTop: 16, gap: FACTS_GAP }}>
          <View style={{ height: FACT_LINE, justifyContent: 'center' }}>
            <SkeletonBlock width="62%" height={14} radius={6} />
          </View>
          <View style={{ height: FACT_LINE, justifyContent: 'center' }}>
            <SkeletonBlock width="84%" height={14} radius={6} />
          </View>
        </View>
        {action ? (
          <View style={{ marginTop: 12, alignItems: 'flex-end' }}>
            <SkeletonBlock width={62} height={36} radius={18} />
          </View>
        ) : null}
        {footer ? (
          <>
            <View style={{ marginTop: 12, height: 1, backgroundColor: theme.border }} />
            <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <SkeletonBlock width={96} height={18} radius={6} />
              <SkeletonBlock width={20} height={20} radius={6} />
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}
