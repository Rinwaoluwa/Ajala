import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useState, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useFontScale } from '@shared/hooks/useFontScale';
import { useLocalMoney } from '@shared/hooks/useLocalMoney';
import { useTheme } from '@shared/hooks/useTheme';
import { formatMinor } from '@shared/money';
import { fontFamily, textStyles } from '@shared/theme';
import { useTypeColors, type TypeColorKey } from '@shared/theme/postTypeColors';

import { SkeletonBlock } from '../feedback/Skeleton';
import { CARD_PHOTOS_ASPECT } from '../media/CardPhotos';
import { Text } from '../ui/Text';
import { areaOf, formatCardDay, formatClock } from './formatPost';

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
 * then when and where side by side with one action at the end of the line
 * (`action`, Join). A card may close with a row of its own under a hairline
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
 * Where is one line and is never cut short (product, 30 Nov): the area and its
 * country's code, "Yaba, NG" or "Berlin, DE", while that fits the room it has,
 * and the code alone, "NG", when it does not (`PlaceLine`). The area is read
 * from the address (`areaOf`): Lagos is one city to Google, so the city alone
 * said "Lagos" for Yaba, Lekki and Surulere alike. The venue's name is on the
 * post's page, not here.
 *
 * Fitted to a phone's width, which is narrower than the design's frame:
 *   - The day is "Thu 26 Nov"; the year is written only when it is not this
 *     one (`formatCardDay`).
 *   - When keeps its width; where takes what is left, and says the code alone
 *     when the city does not fit in it.
 *   - When there is not room for even the code beside the action (larger
 *     text), the action goes under the line, at its end, and where has the
 *     whole width.
 *   - When even that is not room enough (the largest text sizes), when and
 *     where stack, each with a line to itself.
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
   */
  when?: { day: string; time: string | null } | null;
  /**
   * Where: the city and country around the place ("Lagos, Nigeria"), of which the
   * city is written, and the country's code ("NG"), written after it. The
   * place's own name is only written for a post that names no city.
   */
  placeName: string | null;
  localityLabel: string | null;
  countryCode?: string | null;
  /** The place's full address, which names its area ("…, Surulere, Lagos 101241, …"). */
  formattedAddress?: string | null;
  /** Opens the post. */
  onPress: () => void;
  /** At the head of the card: its photos. */
  photos?: ReactNode;
  /** Who posted it (`PostHost`), with the type's tag after their name. It keeps its own press. */
  host?: ReactNode;
  /** At the end of the when-and-where line. */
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
/** Between a glyph and its lines. */
const ICON_GAP = 8;
/** Either side of the hairline between when and where. */
const FACTS_GAP = 12;
/** Letters of the place there is always room for; its whole name when that is shorter. */
const PLACE_LETTERS = 8;
/** How far the title grows with the text size (`Text`, `headingSm`): the price under it grows no further. */
const TITLE_MAX_SCALE = 1.5;
/** The price: the title's size in the heading face's heaviest weight, so it is found at a glance. */
const PRICE = { fontFamily: fontFamily.heading.extrabold, fontWeight: undefined } as const;

/**
 * How wide `count` letters of a fact's first line run, generously: 0.6 em each
 * (the face runs about 0.55), at the person's text size.
 */
const lettersWide = (count: number, scale: number) => Math.ceil(count * textStyles.labelXs.fontSize * 0.6 * scale);

function PostListCardComponent({
  type,
  typeLabel,
  title,
  price = null,
  startAt,
  when = null,
  placeName,
  localityLabel,
  countryCode = null,
  formattedAddress = null,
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

  const day = when ? when.day : formatCardDay(startAt);
  const time = when ? when.time : formatClock(startAt);
  // Where: the area (Yaba, Surulere; else the city) and the country's code, "Yaba, NG"; and the
  // code alone to fall back to when that does not fit. A post that names no city says what it
  // can: the code, else the place's own name.
  const city = areaOf(localityLabel, formattedAddress, placeName);
  const code = countryCode?.trim().toUpperCase() || null;
  const place = city && code ? `${city}, ${code}` : (city ?? code ?? placeName);
  const placeShort = city && code ? code : null;

  // What when and where need to sit side by side: the day in full, and the least the place
  // can say (the country's code; with none, up to PLACE_LETTERS letters). The line they share
  // with the action wraps by this: with room for it and the action, one line; without, the
  // action goes under. Without room for it even alone, the two stack. (Until the line is
  // measured it is taken as roomy: nearly all are.)
  const [lineWidth, setLineWidth] = useState<number | null>(null);
  const whenNeeds = day ? ICON + ICON_GAP + lettersWide(Math.max(day.length, time?.length ?? 0), scale) : 0;
  const whereNeeds = place
    ? ICON + ICON_GAP + lettersWide(placeShort ? placeShort.length : Math.min(place.length, PLACE_LETTERS), scale)
    : 0;
  const factsNeed = whenNeeds + whereNeeds + (day && place ? FACTS_GAP * 2 + 1 : 0);
  const stacked = lineWidth !== null && lineWidth < factsNeed;
  const hasFacts = Boolean(day || place);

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
            // Read out with the country's name in full, not its code.
            accessibilityLabel={[typeLabel, title, cost, costHere, day, time, localityLabel ?? place]
              .filter(Boolean)
              .join(', ')}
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

        {hasFacts || action ? (
          <View
            onLayout={(e) => setLineWidth(e.nativeEvent.layout.width)}
            style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 12 }}
          >
            {/* When and where. Already read out with the post above, so not a second time here. */}
            {hasFacts ? (
              <Pressable
                // A new view for a new basis: Yoga works a view's basis out once and keeps it, so
                // one that changed (the text size, the two stacking) would be laid out by the old.
                key={stacked ? 'stacked' : factsNeed}
                {...press}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                // It grows but is not let shrink, on purpose: Yoga gives a lone child that both
                // grows and shrinks no basis at all (a shortcut that is only right where a row
                // cannot wrap), and the line would then never break. `maxWidth` keeps it inside.
                style={[
                  { flexGrow: 1, flexShrink: 0, maxWidth: '100%', gap: FACTS_GAP },
                  stacked
                    ? { flexBasis: '100%', flexDirection: 'column', gap: 10 }
                    : { flexBasis: factsNeed, flexDirection: 'row', alignItems: 'center' },
                ]}
              >
                {day ? (
                  <Fact
                    icon={<Ionicons name="calendar" size={ICON} color={theme.foreground} />}
                    takes={stacked ? 'line' : 'own'}
                  >
                    <Text variant="labelXs" numberOfLines={1}>
                      {day}
                    </Text>
                    {time ? (
                      <Text variant="bodyXs" tone="muted" numberOfLines={1}>
                        {time}
                      </Text>
                    ) : null}
                  </Fact>
                ) : null}
                {day && place && !stacked ? (
                  <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: theme.border }} />
                ) : null}
                {place ? (
                  <Fact
                    icon={<Ionicons name="location" size={ICON} color={theme.foreground} />}
                    takes={stacked ? 'line' : 'rest'}
                  >
                    <PlaceLine full={place} short={placeShort} />
                  </Fact>
                ) : null}
              </Pressable>
            ) : null}
            {/* At the end of the line it is on: beside when and where, or under them. */}
            {action ? <View style={{ marginLeft: 'auto' }}>{action}</View> : null}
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
 * One fact about the post: a glyph and its words beside it (a line, and for
 * when a quieter line under it). `takes` is the room it has: its `own` width
 * (when, beside where), the `rest` of the line (where), or a `line` to itself
 * (the two stacked).
 */
function Fact({
  icon,
  takes,
  children,
}: {
  icon: ReactNode;
  takes: 'own' | 'rest' | 'line';
  children: ReactNode;
}) {
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: ICON_GAP },
        takes === 'own' ? { flexShrink: 0 } : takes === 'rest' ? { flex: 1 } : { alignSelf: 'stretch' },
      ]}
    >
      {icon}
      <View style={takes === 'own' ? undefined : { flex: 1 }}>{children}</View>
    </View>
  );
}

/**
 * Where, on one line and never cut short: `full` ("Berlin, DE") while it fits
 * the room it has, and `short` (the country's code, "DE") when it does not.
 *
 * Both are measured: the room is this view's width, and what `full` needs is
 * the width of a copy of it laid out of sight on a line as long as it likes.
 * Until both are known `full` is shown (nearly every place fits), clipped
 * rather than dotted for that one frame if it happens not to.
 *
 * With no `short` to fall back to (a post that names no country), `full` may
 * take a second line, and only past that is it cut.
 */
function PlaceLine({ full, short }: { full: string; short: string | null }) {
  const [room, setRoom] = useState<number | null>(null);
  const [needs, setNeeds] = useState<number | null>(null);
  const fits = room === null || needs === null || needs <= room + 0.5;
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      {short ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', top: 0, left: 0, width: MEASURING_LINE, flexDirection: 'row', opacity: 0 }}
        >
          <Text variant="labelXs" numberOfLines={1} onLayout={(e) => setNeeds(e.nativeEvent.layout.width)}>
            {full}
          </Text>
        </View>
      ) : null}
      <Text variant="labelXs" numberOfLines={short ? 1 : 2} ellipsizeMode={short ? 'clip' : 'tail'}>
        {fits || !short ? full : short}
      </Text>
    </View>
  );
}

/** A line longer than any place's name, for measuring one at its natural width. */
const MEASURING_LINE = 2000;

/** Memoised: a long list redraws only the card that changed. */
export const PostListCard = memo(PostListCardComponent);

/**
 * A list card in outline, for a list that is still loading: laid out as a real
 * one is, so nothing shifts when the posts land. `photo` gives it a head,
 * `footer` a foot. Put it inside a `SkeletonPulse`, which makes the blocks
 * breathe together and says "Loading" once.
 */
export function PostListCardSkeleton({
  photo = false,
  footer = false,
  style,
}: {
  photo?: boolean;
  footer?: boolean;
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
        {/* When, where, and the action at the end of their line. */}
        <View style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <SkeletonBlock width={88} height={32} radius={6} />
          <SkeletonBlock width={88} height={32} radius={6} />
          <View style={{ flex: 1 }} />
          <SkeletonBlock width={62} height={36} radius={18} />
        </View>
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
