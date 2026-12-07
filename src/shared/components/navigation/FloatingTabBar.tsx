import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Reanimated, { useAnimatedReaction, useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from '@shared/feedback/haptics';
import { useKeyboardShown } from '@shared/hooks/useKeyboardShown';
import { useLiquidGlass } from '@shared/hooks/useLiquidGlass';
import { useTheme } from '@shared/hooks/useTheme';
import { useAppColorScheme } from '@shared/hooks/useAppColorScheme';
import { fontFamily, palette } from '@shared/theme';

import { GlassBackdrop } from '../surface/GlassBackdrop';
import { SvgIcon } from '../ui/SvgIcon';
import { Text } from '../ui/Text';
import { VectorIcon, type VectorIconName } from '../ui/VectorIcon';
import { tabBarCover } from './tabBarCover';

/**
 * The app's tab bar: one capsule floating over the content, centred near the
 * foot of the screen, with the round "+" (create) in its middle, between the
 * tabs: Home, Explore, +, Trips, Profile.
 *
 *   - The current tab sits on a soft pill; its icon is FILLED in Marigold with
 *     a Marigold label. The others are grey outlines (`VectorIcon`).
 *   - Choosing a tab slides the pill to it (240ms), a little larger while it
 *     travels, and pops the icon as it fills. The whole bar swells very slightly
 *     under the finger.
 *   - The "+" is a teal disc in the bar's middle place, the same on every tab.
 *     It dips a little under the finger. It is not a tab: the pill never rests
 *     under it, and passes behind it on its way from one side to the other.
 *   - It stays as it is while a page scrolls (product, 26 Nov). It used to
 *     shrink to one round button at the left as a list scrolled down, with the
 *     "+" floating above its right end and dropping level with it
 *     (docs/design/tab-bar-motion.md has that study); both are gone.
 *   - A drawer of the page's own that comes up from the foot of the screen
 *     (Explore's search results) is in front of the bar, not behind it. The bar
 *     is over every page, so it cannot be drawn under one: the page says how
 *     far up its drawer reaches (`tabBarCover.ts`), and the bar is not drawn,
 *     touched or read out while that is as high as the bar's top. It gives way
 *     and comes back at once, with no motion of its own, as the drawer's edge
 *     passes its top: 20 ms into the drawer's rise, and 20 ms before the end
 *     of its fall (a frame after, in a recording of each).
 *
 * The pill's slide is driven by React Native's own `Animated` with the native
 * driver, not by Reanimated like the rest of the app: Reanimated's updates wait
 * their turn behind React's whenever a list is drawing rows, and the bar is
 * used while lists draw. Giving way to a drawer is Reanimated's all the same:
 * it has to be read where the drawer is moved, so that the two change in one
 * frame.
 *
 * Liquid Glass where the phone has it, the design's solid surface elsewhere.
 * The glass stays frosted (what scrolls under it shows through); a hairline
 * edge and a soft shadow keep the capsule plain to see, because glass alone
 * disappeared into a white page or a pale map. The "+" is solid on it: glass
 * cannot sample glass. With Reduce Motion the pill jumps rather than slides,
 * and nothing scales.
 *
 * It sizes from the window: the capsule is as wide as its places need, never
 * wider than the screen less its margins, and the tabs and the "+" share it
 * equally. Labels grow with the text size up to 1.3×, beyond which they would
 * collide; on a narrow phone they shrink a little rather than wrap.
 */

export type TabItem = { key: string; label: string; icon: VectorIconName };

export type FloatingTabBarProps = {
  tabs: readonly TabItem[];
  current: string;
  onSelect: (key: string) => void;
  /** The "+" in the middle of the bar. Left out, the bar is its tabs alone. */
  onCreate?: () => void;
  createLabel: string;
};

/** The capsule's height, and how far its foot is from the screen's. Screens place their own floating pieces by these. */
export const TAB_BAR_HEIGHT = 60;
export const tabBarBottom = (insetBottom: number) => Math.max(insetBottom - 12, 8);
/** The bar's top edge, measured up from the foot of the screen. */
export const tabBarTop = (insetBottom: number) => tabBarBottom(insetBottom) + TAB_BAR_HEIGHT;

const BAR = TAB_BAR_HEIGHT;
/** The most a place (a tab, or the "+") takes; on a narrow phone they share what there is. */
const TAB = 84;
/** Between the capsule's edge and the pill under the current tab. */
const PAD = 4;
const SIDE = 20;
const ICON = 24;
/** The icon's top in the bar. */
const ICON_TOP = 9;
/** The "+": a disc that fits the bar with room round it. */
const CREATE = 46;
const INACTIVE = '#A4ACB9';
/** Past the foot of the screen by this much, under a drawer: its shadow goes with it. */
const OFF_SCREEN = 40;

const NATIVE = { useNativeDriver: true } as const;
const SLIDE = { duration: 240, easing: Easing.out(Easing.cubic), ...NATIVE };
const EASE_OUT = Easing.out(Easing.quad);

const between = (value: Animated.Value, from: number, to: number) =>
  value.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

export function FloatingTabBar({ tabs, current, onSelect, onCreate, createLabel }: FloatingTabBarProps) {
  const theme = useTheme();
  const dark = useAppColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const glass = useLiquidGlass();
  // On Android the app shrinks above the keyboard (app/_layout.tsx), which would
  // lift the bar onto the keyboard over the text box. It steps aside while typing.
  const keyboardShown = useKeyboardShown();
  // How far up the page showing has a drawer of its own, read on the UI thread a frame at a
  // time: as high as the bar's top, and the bar is under it. Under it, the bar is moved off
  // the foot of the screen, so that it is neither seen nor touched from that same frame (a
  // touch there is the drawer's). It stays mounted and laid out: glass drawn anew takes its
  // size a frame late, and it must be back at once.
  const cover = tabBarCover(current);
  const top = tabBarTop(insets.bottom);
  const underDrawer = useAnimatedStyle(() => ({
    transform: [{ translateY: cover.value >= top ? top + OFF_SCREEN : 0 }],
  }));
  // The same, told to React, for the screen reader: off the screen is not out of its reach.
  // It hears a few frames later (longer while a page is being drawn), which it does not mind.
  const [covered, setCovered] = useState(false);
  useAnimatedReaction(
    () => cover.value >= top,
    (is, was) => {
      if (is !== was) scheduleOnRN(setCovered, is);
    },
  );

  // The "+" takes the middle place: as many tabs before it as after (one more before, when odd).
  const middle = Math.ceil(tabs.length / 2);
  const places = tabs.length + (onCreate ? 1 : 0);
  const full = Math.min(width - SIDE * 2, places * TAB + PAD * 2);
  const fullLeft = (width - full) / 2;
  const placeWidth = (full - PAD * 2) / places;
  const index = Math.max(
    0,
    tabs.findIndex((t) => t.key === current),
  );
  /** Which place the current tab is in, counting the "+". */
  const place = onCreate && index >= middle ? index + 1 : index;

  // Which place the pill is under (a whole number at rest), and how lifted it is while it travels.
  const [position] = useState(() => new Animated.Value(place));
  const [lift] = useState(() => new Animated.Value(0));
  const [press] = useState(() => new Animated.Value(0));
  const [createPress] = useState(() => new Animated.Value(0));
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) {
      // The first draw: the pill is already where it belongs.
      moved.current = true;
      return;
    }
    if (reduceMotion) {
      position.setValue(place);
      return;
    }
    Animated.timing(position, { toValue: place, ...SLIDE }).start();
    Animated.sequence([
      Animated.timing(lift, { toValue: 1, duration: 90, easing: EASE_OUT, ...NATIVE }),
      Animated.timing(lift, { toValue: 0, duration: 200, easing: EASE_OUT, ...NATIVE }),
    ]).start();
  }, [place, reduceMotion, position, lift]);

  if (Platform.OS === 'android' && keyboardShown) return null;

  const pressIn = () => {
    if (!reduceMotion) Animated.timing(press, { toValue: 1, duration: 120, ...NATIVE }).start();
  };
  const pressOut = () => {
    Animated.timing(press, { toValue: 0, duration: 220, ...NATIVE }).start();
  };
  const tab = (item: TabItem) => (
    <TabButton
      key={item.key}
      item={item}
      active={item.key === current}
      onPressIn={pressIn}
      onPressOut={pressOut}
      onPress={() => {
        if (item.key !== current) haptics.select();
        onSelect(item.key);
      }}
    />
  );
  const capsule = { position: 'absolute', left: 0, top: 0, width: full, height: BAR, borderRadius: BAR / 2 } as const;

  return (
    <Reanimated.View
      pointerEvents="box-none"
      accessibilityElementsHidden={covered}
      importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
      style={[
        { position: 'absolute', left: 0, right: 0, bottom: tabBarBottom(insets.bottom), height: BAR },
        underDrawer,
      ]}
    >
      <Animated.View
        style={[
          { position: 'absolute', left: fullLeft, top: 0, width: full, height: BAR },
          // A touch larger under the finger.
          { transform: [{ scale: between(press, 1, 1.03) }] },
        ]}
      >
        {/* Drawn outside the shape only, so it never greys the glass from underneath. */}
        <View
          pointerEvents="none"
          style={[
            capsule,
            {
              boxShadow: [
                {
                  offsetX: 0,
                  offsetY: 5,
                  blurRadius: 14,
                  spreadDistance: 0,
                  color: dark ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.18)',
                },
              ],
            },
          ]}
        />
        <View style={[capsule, { overflow: 'hidden' }]}>
          {glass ? (
            <>
              {/* Only a breath of the surface colour under the glass: more and the frost is lost. */}
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: dark ? 'rgba(17,20,23,0.28)' : 'rgba(255,255,255,0.24)' },
                ]}
              />
              <GlassBackdrop variant="regular" tint={null} shape={{ capsule: true }} appearance="auto" />
            </>
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.tabBar }]} />
          )}
          <Animated.View
            style={{
              position: 'absolute',
              left: PAD,
              top: PAD,
              width: placeWidth,
              height: BAR - PAD * 2,
              borderRadius: 999,
              backgroundColor: dark ? 'rgba(255,255,255,0.10)' : 'rgba(17,24,39,0.06)',
              transform: [{ translateX: Animated.multiply(position, placeWidth) }, { scale: between(lift, 1, 1.06) }],
            }}
          />
          <View accessibilityRole="tablist" style={{ flex: 1, flexDirection: 'row', paddingHorizontal: PAD }}>
            {tabs.slice(0, middle).map(tab)}
            {onCreate ? (
              <View style={{ flex: 1, height: BAR, alignItems: 'center', justifyContent: 'center' }}>
                <Animated.View style={{ transform: [{ scale: between(createPress, 1, 0.94) }] }}>
                  <Pressable
                    onPress={() => {
                      haptics.impact();
                      onCreate();
                    }}
                    onPressIn={() => {
                      if (!reduceMotion) Animated.timing(createPress, { toValue: 1, duration: 90, ...NATIVE }).start();
                    }}
                    onPressOut={() => Animated.timing(createPress, { toValue: 0, duration: 160, ...NATIVE }).start()}
                    // The whole place is the target, not only the disc.
                    hitSlop={{ top: (BAR - CREATE) / 2, bottom: (BAR - CREATE) / 2, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel={createLabel}
                    style={{
                      width: CREATE,
                      height: CREATE,
                      borderRadius: CREATE / 2,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: theme.primaryFill,
                      shadowColor: palette.tealDark,
                      shadowOpacity: 0.28,
                      shadowRadius: 6,
                      shadowOffset: { width: 0, height: 2 },
                      elevation: 4,
                    }}
                  >
                    <SvgIcon name="plus" size={22} />
                  </Pressable>
                </Animated.View>
              </View>
            ) : null}
            {tabs.slice(middle).map(tab)}
          </View>
        </View>
        {/* The hairline edge, over everything in the capsule. */}
        <View
          pointerEvents="none"
          style={[
            capsule,
            {
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: dark ? 'rgba(255,255,255,0.18)' : 'rgba(17,24,39,0.14)',
            },
          ]}
        />
      </Animated.View>
    </Reanimated.View>
  );
}

function TabButton({
  item,
  active,
  onPress,
  onPressIn,
  onPressOut,
}: {
  item: TabItem;
  active: boolean;
  onPress: () => void;
  onPressIn: () => void;
  onPressOut: () => void;
}) {
  const theme = useTheme();
  const glass = useLiquidGlass();
  const reduceMotion = useReducedMotion();
  // The icon pops 92% → 100% as it fills.
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!active || reduceMotion) return;
    pop.setValue(0.92);
    Animated.timing(pop, { toValue: 1, duration: 180, easing: EASE_OUT, ...NATIVE }).start();
  }, [active, reduceMotion, pop]);
  // On glass the pale grey disappears into bright content behind the bar; the
  // scheme's secondary text colour stays readable on light and dark glass alike.
  const color = active ? theme.accent : glass ? theme.muted : INACTIVE;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={item.label}
      style={{ flex: 1, height: BAR, alignItems: 'center', paddingTop: ICON_TOP, gap: 3 }}
    >
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <VectorIcon name={item.icon} size={ICON} color={color} filled={active} />
      </Animated.View>
      <Text
        variant="labelSm"
        maxFontSizeMultiplier={1.3}
        // One line in the fixed-height bar: on a narrow phone it shrinks a little rather than wrap.
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{
          color,
          fontWeight: undefined,
          fontFamily: active || glass ? fontFamily.body.semibold : undefined,
        }}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}
