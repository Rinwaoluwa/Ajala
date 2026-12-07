import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import Constants from 'expo-constants';
import { useColorScheme } from 'nativewind';
import { Easing, Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type MapPressEvent, type Region } from 'react-native-maps';

import { darkMapStyle, lightMapStyle } from './darkMapStyle';
import {
  cameraShowing,
  cornersOf,
  flightBetween,
  flightMs,
  type MapCamera,
  type MapInsets,
  type MapRegion,
} from './geo';

/**
 * The map, as the app uses it. The only file that imports react-native-maps, so
 * the provider can change without touching a feature (map README).
 *
 * Google Maps on both platforms, with the keys from `GOOGLE_MAPS_IOS_API_KEY` and
 * `GOOGLE_MAPS_ANDROID_API_KEY` (EAS environment variables, read by
 * app.config.js). It follows the colour scheme through `darkMapStyle` and
 * `lightMapStyle`, which also hide businesses and transit.
 *
 * An iOS build made without its key falls back to Apple Maps rather than failing.
 *
 * The map's own chrome is off — compass, toolbar, points of interest — because
 * the screen draws its own controls over it, and businesses' pins would compete
 * with the posts'.
 *
 * Two ways to move the camera. `animateTo` is the map's own move: a short slide
 * at one height, however far it goes (measured on Google Maps for iOS: 0.3 to
 * 0.5s, even across 120 km, and it takes no other length there: the library
 * drops the duration it is given). `flyTo` is a flight, for going to something
 * the person asked for: it draws back, travels and comes down in one movement
 * (`flightBetween`), as long as the way is far. The app flies it, a frame at a
 * time, because the map has no such move of its own.
 */

export type MapKind = 'standard' | 'satellite';

export type MapFlightOptions = {
  /**
   * The part of the map the region is to be seen in, as insets from the map's
   * edges, when something covers more of the map than its padding says (a
   * drawer drawn up over its foot). An edge left out is the padding's.
   */
  clear?: Partial<MapInsets>;
  /** Off, the camera is simply there: no flight (Reduce Motion). On unless said. */
  animated?: boolean;
  /**
   * Called once: a moment before the camera lands, which is the time to bring
   * in what comes with it; or as soon as the flight ends any other way (there
   * was none to make, the person took hold of the map, another move began).
   */
  onArriving?: () => void;
};

export type MapCanvasHandle = {
  /** Moves the camera to a region, easing over `durationMs`. */
  animateTo: (region: MapRegion, durationMs?: number) => void;
  /** Flies the camera to a region: back far enough to see where it is going, across, and down on it. */
  flyTo: (region: MapRegion, options?: MapFlightOptions) => void;
};

export type MapCanvasProps = {
  initialRegion: MapRegion;
  kind?: MapKind;
  /** Whether to draw the person's own position (needs location permission). */
  showsUserLocation?: boolean;
  /** Space the screen's overlays cover, so the map centres in what is left. */
  padding?: { top: number; right: number; bottom: number; left: number };
  /** After a pan or zoom has come to rest. */
  onRegionSettled?: (region: MapRegion) => void;
  /** A tap on the map itself, not on a pin. */
  onPressMap?: () => void;
  children?: ReactNode;
};

/**
 * Whether this build can draw a map. Android's Google Maps closes the app when it
 * starts without an API key, so a build made without GOOGLE_MAPS_ANDROID_API_KEY
 * (app.config.js records it) draws a note in the map's place instead. iOS can
 * always draw one: Google with its key, Apple Maps without.
 */
export const MAP_AVAILABLE =
  Platform.OS !== 'android' || Constants.expoConfig?.extra?.googleMapsAndroid === true;

/** Google Maps draws this build's map: always on Android, on iOS when the build has its key. */
const GOOGLE_MAPS =
  Platform.OS === 'android' || Constants.expoConfig?.extra?.googleMapsIos === true;

const NO_PADDING: MapInsets = { top: 0, right: 0, bottom: 0, left: 0 };
/** How long before a flight lands its `onArriving` is called: what follows starts as the camera slows. */
const ARRIVING_MS = 240;
/** A flight's pace: away briskly, down gently (the "ease" curve, which is also Mapbox's for `flyTo`). */
const FLIGHT_EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(
  {
    initialRegion,
    kind = 'standard',
    showsUserLocation = false,
    padding,
    onRegionSettled,
    onPressMap,
    children,
  },
  ref,
) {
  const map = useRef<MapView>(null);
  // NativeWind's reading of the scheme, as the rest of the app uses (`useAppColorScheme`):
  // React Native's own hook re-renders on its own, ahead of everything else.
  const dark = useColorScheme().colorScheme === 'dark';
  /** The map's size on screen, which a flight needs to know how close "showing a region" is. */
  const size = useRef({ width: 0, height: 0 });
  /** The flight that has the camera, if one does. Ending it stops its frames. */
  const flight = useRef<{ end: () => void } | null>(null);
  // While a flight has the camera the map reports coming to rest at every frame. None of those
  // is a rest: only the last one is passed on.
  const flying = useRef(false);

  const fly = (region: MapRegion, { clear, animated = true, onArriving }: MapFlightOptions = {}) => {
    // Whatever flight had the camera gives it up.
    flight.current?.end();
    let told = false;
    const arriving = () => {
      if (told) return;
      told = true;
      onArriving?.();
    };
    const view = map.current;
    const { width, height } = size.current;
    if (!view || !width || !height) {
      arriving();
      return;
    }
    const within = { ...(padding ?? NO_PADDING), ...clear };

    if (!GOOGLE_MAPS) {
      // Apple's map (an iOS build without the Google key) has no zoom to steer by. Asked to fit
      // the region in what is clear, it goes there its own way.
      const own = padding ?? NO_PADDING;
      view.fitToCoordinates(cornersOf(region), {
        edgePadding: {
          top: within.top - own.top,
          right: within.right - own.right,
          bottom: within.bottom - own.bottom,
          left: within.left - own.left,
        },
        animated,
      });
      arriving();
      return;
    }

    const to = cameraShowing(region, { width, height, padding: padding ?? NO_PADDING }, within);
    const place = (camera: MapCamera) =>
      view.setCamera({ center: { latitude: camera.latitude, longitude: camera.longitude }, zoom: camera.zoom });
    if (!animated) {
      place(to);
      arriving();
      return;
    }

    let frame: number | null = null;
    let over = false;
    const current = {
      end: () => {
        if (over) return;
        over = true;
        if (frame !== null) cancelAnimationFrame(frame);
        if (flight.current === current) flight.current = null;
        flying.current = false;
        arriving();
      },
    };
    flight.current = current;

    void view.getCamera().then(
      (now) => {
        if (over) return;
        const from = { latitude: now.center.latitude, longitude: now.center.longitude, zoom: now.zoom ?? to.zoom };
        const path = flightBetween(from, to, Math.max(width, height));
        const ms = flightMs(path);
        if (ms === 0) {
          current.end();
          place(to);
          return;
        }
        const started = Date.now();
        flying.current = true;
        const step = () => {
          if (over) return;
          const elapsed = Date.now() - started;
          if (ms - elapsed <= ARRIVING_MS) arriving();
          if (elapsed >= ms) {
            // Ended first, so that this last frame's rest is the one the screen hears of.
            current.end();
            place(to);
            return;
          }
          place(path.at(FLIGHT_EASE(elapsed / ms)));
          frame = requestAnimationFrame(step);
        };
        step();
      },
      () => {
        // The map could not say where its camera is: its own move, then.
        if (over) return;
        current.end();
        view.animateToRegion(region as Region);
      },
    );
  };

  useImperativeHandle(ref, () => ({
    animateTo: (region, durationMs = 450) => {
      flight.current?.end();
      map.current?.animateToRegion(region as Region, durationMs);
    },
    flyTo: fly,
  }));

  // A flight does not outlive the map.
  useEffect(() => () => flight.current?.end(), []);

  if (!MAP_AVAILABLE) return <MapUnavailable dark={dark} />;

  return (
    <MapView
      ref={map}
      style={StyleSheet.absoluteFill}
      initialRegion={initialRegion as Region}
      provider={GOOGLE_MAPS ? PROVIDER_GOOGLE : undefined}
      mapType={kind}
      // Apple Maps (the iOS fallback) follows this; Google Maps follows the style.
      userInterfaceStyle={dark ? 'dark' : 'light'}
      customMapStyle={GOOGLE_MAPS ? (dark ? darkMapStyle : lightMapStyle) : undefined}
      showsUserLocation={showsUserLocation}
      showsMyLocationButton={false}
      showsCompass={false}
      toolbarEnabled={false}
      showsPointsOfInterests={false}
      pitchEnabled={false}
      rotateEnabled={false}
      moveOnMarkerPress={false}
      mapPadding={padding}
      onLayout={(e) => {
        size.current = { width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height };
      }}
      // The person has taken hold of the map: it is theirs, and a flight lets go of it.
      onTouchStart={() => flight.current?.end()}
      onRegionChangeComplete={(region) => {
        if (!flying.current) onRegionSettled?.(region);
      }}
      onPress={(e: MapPressEvent) => {
        // A marker tap also reaches the map on iOS; only a tap on the map itself closes things.
        if (e.nativeEvent.action !== 'marker-press') onPressMap?.();
      }}
    >
      {children}
    </MapView>
  );
});

function MapUnavailable({ dark }: { dark: boolean }) {
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
          backgroundColor: dark ? '#1C2B2A' : '#E8EFEE',
        },
      ]}
      accessible
      accessibilityLabel="The map isn't available in this build."
    >
      <Text style={{ textAlign: 'center', fontSize: 14, color: dark ? '#C9D6D4' : '#4A5958' }}>
        The map isn&apos;t available in this build.
      </Text>
    </View>
  );
}

export type MapPinProps = {
  id: string;
  latitude: number;
  longitude: number;
  onPress: () => void;
  accessibilityLabel: string;
  /** Changes to what the pin draws (selected, say): it is redrawn when this changes. */
  version?: string;
  children: ReactNode;
};

/**
 * A pin drawn by the caller. Map SDKs snapshot a custom marker's view; it is
 * tracked only briefly after mount or a change (so images and fonts land) and
 * then frozen, which keeps hundreds of pins cheap to pan over.
 */
export function MapPin({
  id,
  latitude,
  longitude,
  onPress,
  accessibilityLabel,
  version,
  children,
}: MapPinProps) {
  // The version whose drawing has been frozen; until it matches, the pin is tracked.
  const [frozen, setFrozen] = useState<string | null>(null);
  const current = version ?? '';
  const tracking = frozen !== current;

  useEffect(() => {
    const timer = setTimeout(() => setFrozen(current), 600);
    return () => clearTimeout(timer);
  }, [current]);

  return (
    <Marker
      identifier={id}
      coordinate={{ latitude, longitude }}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={tracking}
      onPress={(e) => {
        e.stopPropagation();
        onPress();
      }}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </Marker>
  );
}
