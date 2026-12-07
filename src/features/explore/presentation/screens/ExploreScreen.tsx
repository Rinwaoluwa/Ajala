import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getCurrentCoordinates } from '@core/location/deviceLocation';
import {
  MapCanvas,
  MapPin,
  regionAround,
  regionCovering,
  regionToBbox,
  type MapCanvasHandle,
  type MapKind,
  type MapRegion,
} from '@core/maps';
import { haptics } from '@shared/feedback/haptics';
import {
  Host,
  GlassSurface,
  LoadingRing,
  NativeIcon,
  PageSwipeZones,
  StatusSheet,
  Text,
  icons,
  tabBarTop,
  useOnSignal,
} from '@shared/components';
import { useDebouncedValue } from '@shared/hooks/useDebouncedValue';
import { useLiquidGlass } from '@shared/hooks/useLiquidGlass';
import { useTheme } from '@shared/hooks/useTheme';
import { SCREEN_GUTTER } from '@shared/theme';

import { useSubscription } from '@features/payment';

import type {
  Bbox,
  ListedPost,
  MapPin as Pin,
  PlaceLocation,
  PostPreview,
  PostType,
} from '../../domain/entities/Explore';
import {
  NO_FILTERS,
  filtersActive,
  maxBboxSpan,
  needsPrices,
  readSearch,
  type MapFilters,
  type ReportReasonKey,
  type RsvpAction,
} from '../../domain/rules/exploreRules';
import { FilterSheet } from '../components/FilterSheet';
import { InterestChips } from '../components/InterestChips';
import { ExploreListSheet } from '../components/ExploreListSheet';
import { MapButton } from '../components/MapButton';
import { MapSearchBar } from '../components/MapSearchBar';
import { DRAWER_REST } from '../components/mapDrawerMotion';
import { MiniPostCard, miniCardEntering, miniCardExiting } from '../components/MiniPostCard';
import { PinMarker } from '../components/PinMarker';
import { ReportActivityDialog } from '../components/ReportActivityDialog';
import { RsvpNoticeDialog } from '../components/RsvpNoticeDialog';
import { SearchDrawer, type SearchDrawerHandle } from '../components/SearchDrawer';
import { exploreCopy, exploreErrorMessages, typeLabels } from '../copy';
import { useJoinPost } from '../hooks/useJoinPost';
import { useMapPins } from '../hooks/useMapPins';
import { usePostPreview } from '../hooks/usePostPreview';
import { useRecentSearches } from '../hooks/useRecentSearches';
import { useReportPost } from '../hooks/useReportPost';
import { useRsvpNotice } from '../hooks/useRsvpNotice';
import { useSearchPosts } from '../hooks/useSearchPosts';

/**
 * The Explore tab (Figma Explore map, light and dark; API map §7): the map
 * around where the feed looks, full screen under the tab bar, with its pins.
 *
 * Choosing an interest brings its posts onto the screen: the chip lights at
 * once, and when the chips have been left alone for a moment the map asks for
 * that interest and eases to frame its posts in the person's area. Tapping
 * through several quickly asks and moves once, for the last one.
 *
 * Over it: the search field and the filter button, the interest chips ("All
 * interests" and the person's own; a chosen one draws the posts with it, from
 * the post search), the map
 * controls on the right (locate me, map style, "Happening today"), and View List,
 * which opens the Explore sheet. Tapping a pin opens its mini card above the tab
 * bar; joining from it shows "Before you RSVP" the first time.
 *
 * Searching from the field takes the map to what is found (product, 7 Dec; the
 * feature's README has the study behind it). While the search is on its way
 * the status line says so. When it is answered, what it found becomes the
 * map's pins, the camera flies to them (`flyTo`: back, across and down, the
 * way Snap Map goes to a place that was searched for), framed in the upper
 * part of the map, and as it lands a drawer comes up over the lower half with
 * the same results listed (`SearchDrawer`). The map above the drawer is still
 * the person's to move, and tapping one of its pins brings that result's card
 * to the top of the drawer. The search ends when the drawer is closed, its
 * words are changed or cleared, or an interest is chosen: the map's own pins
 * come back. A search is by its words alone: the chosen interest is let go
 * when one starts, and the date and price filters are not applied to it.
 *
 * The map starts where the phone is; pins load for the box the map settles on.
 * The server says where it looks (`origin`): when that is somewhere else — a
 * teleport, or the phone could not say where it is — the camera goes there.
 *
 * How far pins reach is the server's word too (`reach`): a free reader only
 * gets pins within 30 km of the origin, so panning further says so and offers
 * Teleport (`onTeleport`, Home's Travel) rather than "No activities here yet".
 * A subscriber may ask for a box up to 20° wide instead of 5°. With no location
 * and no teleport (404 NO_LOCATION) the status asks for location and offers a
 * place the same way.
 */

/** How far above the dock the map controls sit: clear of a mini card at the default text size. */
const CONTROLS_LIFT = 168;

/** Used only if the phone cannot say where it is: the whole map, nothing loaded. */
const WORLD: MapRegion = regionAround(0, 0, 60);
/** How much of the map shows round an activity chosen from the search: a few streets each way. */
const FOUND_SPAN = 0.03;
/** Kept clear round what a search found, in points: half a pin and the tag over it. */
const PIN_ROOM = 20;

export type ExploreScreenProps = {
  /** `type`, when known: the post page then names a locked Plan as a Plan. */
  onOpenPost: (postId: string, type?: PostType) => void;
  /** Opens Travel (Home's city picker), to look somewhere the map can't reach. */
  onTeleport: () => void;
  /** Changes when the Explore tab is tapped while Explore is in front: the map goes back to where the person is. */
  toStartSignal?: number;
  /**
   * Kept at how far up from the foot of the screen the results drawer reaches, in points. The
   * drawer goes in front of the tab bar, which is the layout's to draw: the bar gives way by this.
   */
  footCover?: SharedValue<number>;
};

/**
 * How long the interest chips must be left alone before the map follows. The
 * chip itself lights at once; the pins and the camera wait for the last tap of
 * a run, so tapping through several interests asks once and moves once.
 */
const INTEREST_SETTLE_MS = 280;
/** The camera easing onto an interest's posts. */
const INTEREST_FLY_MS = 650;

/** Rounded to about 100 m, so the same origin answered twice is one place. */
const originKey = (o: { lat: number; lng: number; source: string }) =>
  `${o.source}:${o.lat.toFixed(3)},${o.lng.toFixed(3)}`;

export function ExploreScreen({ onOpenPost, onTeleport, toStartSignal, footCover }: ExploreScreenProps) {
  const glass = useLiquidGlass();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const map = useRef<MapCanvasHandle>(null);
  const inFront = useIsFocused();
  const { isPro } = useSubscription();
  const span = maxBboxSpan(isPro);

  const [initialRegion, setInitialRegion] = useState<MapRegion | null>(null);
  const [bbox, setBbox] = useState<Bbox | null>(null);
  const [interestId, setInterestId] = useState<string | null>(null);
  const [filters, setFilters] = useState<MapFilters>(NO_FILTERS);
  const [kind, setKind] = useState<MapKind>('standard');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  // Changes each time View List is tapped: the list starts afresh. It is left alone when the
  // list closes only to show a result, so the search is still there on the way back.
  const [listSession, setListSession] = useState(0);
  // A result was opened from the list: coming back lands on the list, not the map.
  const backToList = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!backToList.current) return;
      backToList.current = false;
      setListOpen(true);
    }, []),
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [noticeFor, setNoticeFor] = useState<PostPreview | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [reportSent, setReportSent] = useState(false);
  // The words searched for from the map's field. Until the search is ended, what they find
  // is what the map's pins are, and is listed in the drawer.
  const [searched, setSearched] = useState<string | null>(null);
  // The results drawer, and whether it has been brought up. It comes up as the camera lands on
  // what was found, told by its handle and not by state here: see `SearchDrawer` for why.
  const drawer = useRef<SearchDrawerHandle>(null);
  const drawerUp = useRef(false);
  // The words whose drawer is on its way down. Their search ends when it has gone, and only
  // theirs: another may have been run by then.
  const closing = useRef<string | null>(null);
  // The result whose pin was tapped: its card is brought to the top of the drawer. `tap`
  // counts the taps, so the same pin tapped again brings it back.
  const [shownResult, setShownResult] = useState<{ id: string; tap: number } | null>(null);
  // One character was searched for: the status line asks for more.
  const [searchTooShort, setSearchTooShort] = useState(false);

  // The chips show `interestId` at once; the map asks for `shownInterest`, which follows once
  // the chips have been left alone (see INTEREST_SETTLE_MS).
  const shownInterest = useDebouncedValue(interestId, INTEREST_SETTLE_MS);
  const reduceMotion = useReducedMotion();
  const pins = useMapPins(bbox, null, filters, null, shownInterest);
  const found = useSearchPosts(searched);
  const recentSearches = useRecentSearches();
  const preview = usePostPreview(selectedId);
  const joining = useJoinPost();
  const notice = useRsvpNotice();
  const report = useReportPost();

  // Whether the map opened on the phone's own position (else the whole world, until the server says where).
  const startedOnPhone = useRef(false);
  useEffect(() => {
    let live = true;
    void getCurrentCoordinates().then((at) => {
      if (!live) return;
      startedOnPhone.current = !!at;
      const region = at ? regionAround(at.lat, at.lng) : WORLD;
      setInitialRegion(region);
      // Asked even with no position: a teleport still answers, and NO_LOCATION says what to do.
      setBbox(regionToBbox(region, span));
    });
    return () => {
      live = false;
    };
    // Only on opening; later boxes come from the map settling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const settle = useCallback((region: MapRegion) => setBbox(regionToBbox(region, span)), [span]);

  const locate = async () => {
    const at = await getCurrentCoordinates();
    if (at) map.current?.animateTo(regionAround(at.lat, at.lng));
    pins.retry();
  };

  const goTo = (place: PlaceLocation) => map.current?.animateTo(regionAround(place.lat, place.lng, 0.15), 600);

  // Follow the server's origin when it moves: a teleport, coming home, or a
  // first answer for a map that opened without the phone's position.
  const followed = useRef<string | null>(null);
  const origin = pins.origin;
  const followKey = origin ? originKey(origin) : null;
  useEffect(() => {
    if (!origin || !followKey || followKey === followed.current) return;
    const first = followed.current === null;
    followed.current = followKey;
    if (first && origin.source === 'device' && startedOnPhone.current) return;
    map.current?.animateTo(regionAround(origin.lat, origin.lng), 600);
    // `followKey` stands for `origin`, which is a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followKey]);

  // An interest chosen: once its posts have arrived, the camera eases to frame the ones in the
  // person's area, bringing them onto the screen. Once per choice: after that the map is theirs
  // to move. Nothing found leaves the map where it is (the status line says so).
  const framed = useRef<string | null>(null);
  const answered = pins.answeredInterest;
  const interestPins = pins.pins;
  useEffect(() => {
    if (shownInterest === null) {
      framed.current = null;
      return;
    }
    if (answered !== shownInterest || framed.current === shownInterest) return;
    framed.current = shownInterest;
    const region = regionCovering(
      interestPins.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      { around: origin ? { latitude: origin.lat, longitude: origin.lng } : null },
    );
    if (region) map.current?.animateTo(region, reduceMotion ? 0 : INTEREST_FLY_MS);
    // `origin` is a new object on every render; where it is only matters at the moment of framing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownInterest, answered, interestPins, reduceMotion]);

  // A search from the map's field. On its way (`searching`), nothing on the map changes but
  // the status line. Answered, what it found is the map's pins: the ones with a place.
  const searching = searched !== null && found.loading;
  const searchAnswered = searched !== null && !found.loading && !found.error;
  const foundPins = useMemo<Pin[]>(
    () =>
      found.items.flatMap((post) =>
        post.lat === null || post.lng === null
          ? []
          : [{ id: post.id, type: post.type, lat: post.lat, lng: post.lng, title: post.title, startAt: post.startAt ?? '' }],
      ),
    [found.items],
  );
  const shownPins = searchAnswered ? foundPins : pins.pins;
  // The results drawer is there, up or about to be: what is under it is not read out.
  const resultsOnMap = searched !== null && !searching;
  // What the search field and the chips cover at the head of the map, at the default text size;
  // and where the chips really end, down from the top of the screen, which is further at a
  // large one. What a search finds is framed under whichever is lower.
  const mapTop = insets.top + 110;
  const chips = useRef<View>(null);
  const chipsEnd = useRef(0);
  // How much of the screen the results drawer takes at rest: the map is framed in the rest.
  const { height: screenHeight } = useWindowDimensions();
  const drawerRest = Math.round(screenHeight * DRAWER_REST);

  // The search answered: the camera flies to what it found, framed in the part of the map the
  // drawer will leave, and the drawer comes up as it lands. Once per answer: after that the
  // map is the person's to move ("Show more" adds pins and moves nothing). With nothing to
  // fly to (nothing found, or none of it with a place) the drawer comes up where the map is,
  // and says so.
  const flown = useRef<string | null>(null);
  const searchFailed = found.error !== null;
  useEffect(() => {
    if (searched === null || searching) {
      // No answer on the map (none asked for, or one on its way, perhaps again after Travel
      // has moved where search looks): the next one is flown to.
      flown.current = null;
      drawerUp.current = false;
      closing.current = null;
      return;
    }
    const raise = () => {
      drawerUp.current = true;
      // Up (again): no longer on its way down.
      closing.current = null;
      drawer.current?.bringUp();
    };
    if (searchFailed) {
      // The drawer comes up where the map is and says the search failed. It is not counted as
      // flown to: tried again from there and answered, the camera goes to what was found.
      raise();
      return;
    }
    if (flown.current === searched) return;
    flown.current = searched;
    const words = searched;
    // Still this search: it may have been ended, or run again with other words, on the way.
    const bringUp = () => {
      if (flown.current === words) raise();
    };
    const region = regionCovering(
      foundPins.map((pin) => ({ latitude: pin.lat, longitude: pin.lng })),
      { around: origin ? { latitude: origin.lat, longitude: origin.lng } : null },
    );
    const canvas = map.current;
    if (!region || !canvas) {
      bringUp();
      return;
    }
    canvas.flyTo(region, {
      // Room for a pin and its tag inside what is clear, so none is cut by the chips or the drawer.
      clear: { top: Math.max(mapTop, chipsEnd.current) + PIN_ROOM, bottom: drawerRest + PIN_ROOM },
      animated: !reduceMotion,
      onArriving: bringUp,
    });
    // `origin` is a new object on every render; where it is only matters at the moment of flying.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searched, searching, searchFailed, foundPins, mapTop, drawerRest, reduceMotion]);

  // The drawer has gone down: the search it was closing ends, and only that one (another may
  // have been run by then).
  const drawerClosed = () => {
    const words = closing.current;
    closing.current = null;
    setShownResult(null);
    setSearched((now) => (now === words ? null : now));
  };
  // The search over. With the drawer up, it goes down first and takes the search with it when
  // it has gone (`drawerClosed`), so its list is still there on the way down, and nothing here
  // is drawn again until then: the drawer starts down the moment it is asked to. With none up
  // yet, the search simply ends.
  const endSearch = () => {
    setSearchTooShort(false);
    if (closing.current !== null && closing.current === searched) {
      // Asked again while the drawer is on its way down: the search ends now, not when it has
      // gone. (Should the drawer ever fail to say it has gone, this is also the way out.)
      drawerClosed();
      return;
    }
    const up = drawer.current;
    if (drawerUp.current && up) {
      drawerUp.current = false;
      closing.current = searched;
      up.close();
    } else {
      setShownResult(null);
      setSearched(null);
    }
  };

  // The Explore tab tapped while on Explore: the map back on where the person is, any open card
  // closed and any search ended.
  useOnSignal(toStartSignal, () => {
    setSelectedId(null);
    if (searched !== null) endSearch();
    void locate();
  });

  const select = (id: string | null) => {
    // A tick as a pin is picked (not when the card is closed).
    if (id !== null && id !== selectedId) haptics.select();
    joining.reset();
    setSelectedId(id);
  };

  // The list, opened anew (View List), on its browse page.
  const openList = () => {
    // Whatever card was up goes: the list is about to cover it.
    select(null);
    setListSession((n) => n + 1);
    setListOpen(true);
  };

  // The Search key on the map's field. Two characters or more are searched for (spec §2.18);
  // one is too few, and the status line says so.
  const runSearch = (typed: string) => {
    const read = readSearch(typed);
    if (read.kind !== 'ready') {
      setSearchTooShort(read.kind === 'tooShort');
      return;
    }
    setSearchTooShort(false);
    // The same words again: they are already what the map shows. If their search failed, it is
    // tried again, as the drawer's own "Try again" does.
    if (read.words === searched) {
      if (found.error) found.retry();
      return;
    }
    // The map is about to show what the field says and nothing else: whatever card was up
    // goes, and so does a chosen interest.
    select(null);
    setInterestId(null);
    setShownResult(null);
    // A search run is kept with the recent ones, which the Explore list's own box offers.
    recentSearches.add(read.words);
    setSearched(read.words);
  };

  // One of the found pins tapped: its card comes to the top of the drawer.
  const showResult = (id: string) => {
    if (id !== shownResult?.id) haptics.select();
    setShownResult((was) => ({ id, tap: (was?.tap ?? 0) + 1 }));
  };

  // An activity chosen from the search results: the camera goes to it and its card comes up, as
  // if its pin had been tapped. The pin itself arrives with the pins of where the map settles.
  // One with no position to go to (it is not shown on the map) opens its page instead.
  const showOnMap = (post: ListedPost) => {
    if (post.lat === null || post.lng === null) {
      onOpenPost(post.id, post.type);
      return;
    }
    map.current?.animateTo(regionAround(post.lat, post.lng, FOUND_SPAN), reduceMotion ? 0 : 600);
    select(post.id);
  };

  const join = (post: PostPreview, action: RsvpAction) => {
    if (action.kind !== 'join') return;
    if (!notice.seen) return setNoticeFor(post);
    joining.join(post);
  };

  // The card's ⋯ is a menu with "Report activity" (native on iOS); choosing it lands here.
  const reportPost = (postId: string) => {
    report.reset();
    setReportFor(postId);
  };

  const submitReport = async (keys: ReportReasonKey[], details: string) => {
    if (!reportFor) return;
    try {
      await report.submit({ postId: reportFor, keys, details });
      setReportFor(null);
      setReportSent(true);
    } catch {
      // Shown under the details box by `report.error`.
    }
  };

  const bottom = tabBarTop(insets.bottom) + 12;
  const [dockHeight, setDockHeight] = useState(0);
  const reachPlace = origin?.source === 'teleport' && origin.label ? origin.label.split(',')[0] : null;
  const status: { text: string; action: { label: string; onPress: () => void } | null } | null = searchTooShort
    ? { text: exploreCopy.list.searchTooShort, action: null }
    : searched !== null
      ? // A search has the map: the line is about it alone. Answered, the drawer does the talking.
        searching
        ? { text: exploreCopy.map.searching, action: null }
        : null
    : pins.error
    ? pins.error === 'noLocation'
      ? {
          text: exploreErrorMessages.noLocation,
          action: { label: exploreCopy.map.choosePlace, onPress: onTeleport },
        }
      : { text: exploreCopy.map.loadFailed, action: { label: exploreCopy.map.retry, onPress: pins.retry } }
    : pins.pricesFailed
      ? { text: exploreCopy.map.pricesFailed, action: { label: exploreCopy.map.retry, onPress: pins.retry } }
    : pins.outsideReach
      ? {
          text: reachPlace ? exploreCopy.map.outsideReachTeleported(reachPlace) : exploreCopy.map.outsideReach,
          action: { label: exploreCopy.map.teleport, onPress: onTeleport },
        }
      : pins.loaded && !pins.fetching && pins.pins.length === 0
        ? filtersActive(filters)
          ? {
              text: filters.date === 'today' && !needsPrices(filters) ? exploreCopy.map.emptyToday : exploreCopy.map.emptyFiltered,
              action: { label: exploreCopy.map.clearFilters, onPress: () => setFilters(NO_FILTERS) },
            }
          : { text: exploreCopy.map.empty, action: null }
        : null;

  return (
    <View className="flex-1 bg-background">
      {initialRegion ? (
        <Animated.View entering={FadeIn.duration(250)} style={{ flex: 1 }}>
          <MapCanvas
            ref={map}
            initialRegion={initialRegion}
            kind={kind}
            // Only while Explore is in front. The map is kept ready beside Home and Trips
            // (so a swipe to it shows the map, not an empty page), and following the phone's
            // position all that time, out of sight, would spend battery on nothing.
            showsUserLocation={inFront}
            padding={{ top: mapTop, right: 0, bottom, left: 0 }}
            onRegionSettled={settle}
            onPressMap={() => (searchAnswered ? setShownResult(null) : select(null))}
          >
            {shownPins.map((pin) => {
              // A found pin's card is in the drawer; any other pin's is the mini card.
              const chosen = (searchAnswered ? shownResult?.id : selectedId) === pin.id;
              return (
                <MapPin
                  key={pin.id}
                  id={pin.id}
                  latitude={pin.lat}
                  longitude={pin.lng}
                  version={chosen ? 'on' : 'off'}
                  accessibilityLabel={`${typeLabels[pin.type]}: ${pin.title}`}
                  onPress={() => (searchAnswered ? showResult(pin.id) : select(pin.id))}
                >
                  <PinMarker pin={pin} selected={chosen} />
                </MapPin>
              );
            })}
          </MapCanvas>
        </Animated.View>
      ) : (
        <View className="flex-1 items-center justify-center">
          <LoadingRing size={48} accessibilityLabel="Loading the map" />
        </View>
      )}
      {/* Over the map, under everything else: a drag from either side of the screen (or on the
          tab bar) turns to the next page; anywhere else it moves the map. */}
      <PageSwipeZones />

      {/* Search and filter, and under them the type chips, the status line and the results
          drawer. The layer runs to the foot of the screen and sits over everything else on the
          map, so the drawer (which comes up over the chips, the map's buttons and View List)
          is inside it and on top; it takes no touches itself. */}
      <View
        pointerEvents="box-none"
        style={{ position: 'absolute', top: insets.top + 8, left: 0, right: 0, bottom: 0, zIndex: 1 }}
      >
        <MapSearchBar
          searched={searched}
          onSearch={runSearch}
          onEdit={(text) => {
            setSearchTooShort(false);
            // The words on the map were changed or cleared: they are no longer what it shows.
            if (searched !== null && text.trim() !== searched) endSearch();
          }}
          onShowPost={showOnMap}
          onChoose={goTo}
          onOpenFilters={() => setFiltersOpen(true)}
          filtersActive={filtersActive(filters)}
        >
          <View
            ref={chips}
            className="mt-10"
            onLayout={() =>
              chips.current?.measureInWindow((_x, y, _width, height) => {
                // Only a real answer is kept: the camera is worked out from it.
                if (Number.isFinite(y + height)) chipsEnd.current = y + height;
              })
            }
          >
            <InterestChips
              value={interestId}
              onChange={(id) => {
                // The map shows one thing at a time: an interest chosen ends a search.
                if (searched !== null) endSearch();
                setInterestId(id);
              }}
            />
          </View>
          {status ? (
            <Animated.View
              // Glass materialises by itself; a fade would make it blink (see GlassSurface).
              entering={glass ? undefined : FadeIn.duration(200)}
              exiting={glass ? undefined : FadeOut.duration(160)}
              className="mt-10 items-center"
              // Side margins, so a status that wraps at large text stays off the screen edges.
              style={{ paddingHorizontal: SCREEN_GUTTER }}
            >
              <GlassSurface fallbackColor={theme.card} style={{ borderRadius: 999 }}>
                <Pressable
                  onPress={status.action?.onPress}
                  disabled={!status.action}
                  accessibilityRole={status.action ? 'button' : 'text'}
                  accessibilityLiveRegion="polite"
                  style={{ paddingHorizontal: 14, paddingVertical: 8 }}
                >
                  <Text variant="labelSm" className="text-center">
                    {status.text}
                    {status.action ? (
                      <Text variant="labelSm" tone="link">{`  ${status.action.label}`}</Text>
                    ) : null}
                  </Text>
                </Pressable>
              </GlassSurface>
            </Animated.View>
          ) : null}
          {/* Mounted once the search is answered, a moment before it is brought up, so that what
              is in it is drawn by the time it rises. */}
          {searched !== null && !searching ? (
            <SearchDrawer
              ref={drawer}
              words={searched}
              search={found}
              inFront={inFront}
              rest={drawerRest}
              shown={shownResult}
              onDismiss={endSearch}
              onClosed={drawerClosed}
              footCover={footCover}
              onOpenPost={onOpenPost}
            />
          ) : null}
        </MapSearchBar>
      </View>

      {/* Map controls, right side above the card's place. Under the results drawer while a
          search's results are on the map, so not read out then. */}
      <View
        pointerEvents="box-none"
        accessibilityElementsHidden={resultsOnMap}
        importantForAccessibility={resultsOnMap ? 'no-hide-descendants' : 'auto'}
        // Above the card's place, or above the card itself when big text makes it taller.
        style={{
          position: 'absolute',
          right: SCREEN_GUTTER,
          bottom: bottom + Math.max(CONTROLS_LIFT, dockHeight + 12),
          gap: 12,
        }}
      >
        <MapButton
          icon={icons.locate}
          accessibilityLabel={exploreCopy.map.locate}
          onPress={() => void locate()}
        />
        <MapButton
          icon={icons.layers}
          accessibilityLabel={kind === 'satellite' ? exploreCopy.map.satelliteOn : exploreCopy.map.layers}
          active={kind === 'satellite'}
          onPress={() => setKind((k) => (k === 'standard' ? 'satellite' : 'standard'))}
        />
        <MapButton
          icon={icons.bolt}
          tone="primary"
          active={filters.date === 'today'}
          accessibilityLabel={exploreCopy.map.today}
          onPress={() => setFilters((f) => ({ ...f, date: f.date === 'today' ? 'any' : 'today' }))}
        />
      </View>

      {/* The mini card, or View List when no pin is open. Under the results drawer too. */}
      <View
        pointerEvents="box-none"
        accessibilityElementsHidden={resultsOnMap}
        importantForAccessibility={resultsOnMap ? 'no-hide-descendants' : 'auto'}
        style={{ position: 'absolute', left: SCREEN_GUTTER, right: SCREEN_GUTTER, bottom }}
        onLayout={(e) => setDockHeight(e.nativeEvent.layout.height)}
      >
        {selectedId ? (
          <Animated.View key={selectedId} entering={miniCardEntering} exiting={miniCardExiting}>
            <MiniPostCard
              post={preview.post}
              loading={preview.loading}
              error={preview.error}
              joinError={joining.errorFor === selectedId ? joining.error : null}
              joining={joining.joining}
              onRetry={preview.retry}
              onJoin={join}
              onPreview={() => onOpenPost(selectedId, pins.pins.find((pin) => pin.id === selectedId)?.type)}
              onReport={() => reportPost(selectedId)}
              onClose={() => select(null)}
            />
          </Animated.View>
        ) : (
          <Animated.View
            entering={glass ? undefined : FadeIn.duration(200)}
            exiting={glass ? undefined : FadeOut.duration(150)}
            // Centred across the map, clear of the map buttons on the right.
            style={{ alignSelf: 'center' }}
          >
            <GlassSurface
              fallbackColor={theme.selectedFill}
              tint={glass ? `${theme.selectedFill}CC` : null}
              interactive
              style={{ borderRadius: 999 }}
            >
              <Pressable
                onPress={openList}
                accessibilityRole="button"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 16,
                  minHeight: 44,
                }}
              >
                <Host matchContents pointerEvents="none" ignoreSafeArea="all">
                  <NativeIcon source={icons.list} size={14} color={theme.selectedForeground} />
                </Host>
                <Text variant="labelSm" style={{ color: theme.selectedForeground }}>
                  {exploreCopy.map.viewList}
                </Text>
              </Pressable>
            </GlassSurface>
          </Animated.View>
        )}
      </View>

      <FilterSheet
        isPresented={filtersOpen}
        value={filters}
        onApply={(next) => {
          setFilters(next);
          setFiltersOpen(false);
        }}
        onDismiss={() => setFiltersOpen(false)}
        // Switching the maximum's currency is a Travel Pro feature.
        canChooseCurrency={isPro}
      />
      <ExploreListSheet
        isPresented={listOpen}
        session={listSession}
        onDismiss={() => setListOpen(false)}
        // The list is a modal over the whole app, so it steps aside for the screen it opens
        // and comes back when that screen is left.
        onOpenMeetup={(id, type) => {
          backToList.current = true;
          setListOpen(false);
          onOpenPost(id, type);
        }}
        // The map's own interest: the list and the map behind it show the same thing.
        interestId={interestId}
        onInterestChange={setInterestId}
      />
      <RsvpNoticeDialog
        isPresented={noticeFor !== null}
        onDismiss={() => setNoticeFor(null)}
        onAccept={() => {
          const post = noticeFor;
          notice.acknowledge();
          setNoticeFor(null);
          if (post) joining.join(post);
        }}
      />
      <ReportActivityDialog
        isPresented={reportFor !== null}
        submitting={report.submitting}
        error={report.error}
        onSubmit={(keys, details) => void submitReport(keys, details)}
        onDismiss={() => setReportFor(null)}
      />
      <StatusSheet
        isPresented={reportSent}
        tone="success"
        title={exploreCopy.report.sentTitle}
        message={exploreCopy.report.sentBody}
        actionLabel={exploreCopy.report.sentAction}
        onAction={() => setReportSent(false)}
        onDismiss={() => setReportSent(false)}
      />
    </View>
  );
}
