import { Fragment, useState, type ReactNode } from 'react';
import { Platform, TouchableOpacity, View } from 'react-native';

import { openInApp } from '@core/links/openInApp';
import {
  DetailSheet,
  Host,
  NativeIcon,
  SvgIcon,
  Text,
  VectorIcon,
  icons,
  type DetailSheetContent,
} from '@shared/components';
import { useFontScale } from '@shared/hooks/useFontScale';
import { useTheme } from '@shared/hooks/useTheme';
import { fontFamily } from '@shared/theme';

import { profileViewCopy } from '../profileViewCopy';

/**
 * "Travel details" (Figma Own Profile, Other User): a pale card with a plane
 * heading, then one row per thing the person told us. A row is its icon, its
 * name in bold, and what it holds beside the name on the same line: languages
 * and travel style as one line of small pills, favourite places as words, the
 * travel journal (website), Instagram and TikTok as links; and, on your own
 * profile, Saved activities. Rows sit under hairlines.
 *
 * A row is always one line: pills that do not fit are left out, and a long
 * place name ends in "…". Tapping languages, travel style or favourite places
 * opens the system's bottom sheet with everything the row holds, one to a line
 * (`DetailSheet`). A link opens in the in-app browser; Saved activities opens
 * that screen. Every row that answers a tap has a chevron.
 *
 * At large text sizes the name goes above what the row holds, so neither is
 * squeezed. Rows with nothing to show are left out, and so is the card when
 * every row is.
 */

export type TravelDetailsData = {
  languages: string[];
  travelStyles: string[];
  places: string[];
  website?: string | null;
  instagram?: string | null;
  tiktok?: string | null;
};

type Row = {
  key: string;
  icon: ReactNode;
  label: string;
  /** One line of pills. */
  pills?: string[];
  /** Places, each as the server names it ("Lisbon, Portugal"). */
  places?: string[];
  /** A page outside the app: what is shown for it. */
  link?: string;
  /** A row that goes somewhere of its own (a link, Saved activities). */
  onPress?: () => void;
  a11y: string;
};

const ICON = 20;
const ICON_COLUMN = 22;
const GAP = 12;
/** A small pill: its 16pt line and 3pt above and below. */
const PILL_PAD = 3;
const PILL_LINE = 16;
const LABEL = { fontFamily: fontFamily.body.semibold, fontWeight: undefined } as const;
const HEADING = { fontFamily: fontFamily.heading.bold, fontWeight: undefined } as const;

/** "Lisbon" from "Lisbon, Portugal": several places share one line by their first names. */
const firstName = (place: string) => place.split(',')[0]?.trim() || place;

export function TravelDetails({
  data,
  onSaved,
}: {
  data: TravelDetailsData;
  /** Your own profile: the Saved activities row. */
  onSaved?: () => void;
}) {
  const theme = useTheme();
  const copy = profileViewCopy;
  const iconColor = theme.primary;
  const rows: Row[] = [];
  // The row whose details are open in the sheet.
  const [detail, setDetail] = useState<DetailSheetContent | null>(null);

  if (data.languages.length) {
    rows.push({
      key: 'languages',
      icon: <VectorIcon name="chat" size={ICON} color={iconColor} />,
      label: copy.languages,
      pills: data.languages,
      a11y: `${copy.languages}: ${data.languages.join(', ')}`,
    });
  }
  if (data.travelStyles.length) {
    rows.push({
      key: 'styles',
      icon: <VectorIcon name="luggage" size={ICON} color={iconColor} />,
      label: copy.travelStyles,
      pills: data.travelStyles,
      a11y: `${copy.travelStyles}: ${data.travelStyles.join(', ')}`,
    });
  }
  if (data.places.length) {
    rows.push({
      key: 'places',
      icon: <VectorIcon name="pin" size={ICON} color={iconColor} />,
      label: copy.favouriteDestinations,
      places: data.places,
      a11y: `${copy.favouriteDestinations}: ${data.places.join('; ')}`,
    });
  }

  const handle = (v: string) => v.replace(/^@/, '');
  const link = (key: string, label: string, shown: string, url: string) =>
    rows.push({
      key,
      icon:
        key === 'website' ? (
          <Host matchContents pointerEvents="none" ignoreSafeArea="all">
            <NativeIcon source={icons.book} size={18} color={iconColor} />
          </Host>
        ) : (
          <SvgIcon name="send" size={16} tint={iconColor} />
        ),
      label,
      link: shown,
      // Every link, a website or Instagram and TikTok, opens in the in-app browser.
      onPress: () => void openInApp(url),
      a11y: `${label}: ${shown}. ${copy.openLink(shown)}`,
    });

  if (data.website) {
    const site = data.website;
    link(
      'website',
      copy.travelJournal,
      site.replace(/^https?:\/\//, '').replace(/\/$/, ''),
      site.startsWith('http') ? site : `https://${site}`,
    );
  }
  if (data.instagram) {
    const h = handle(data.instagram);
    link('instagram', copy.instagram, `@${h}`, `https://instagram.com/${h}`);
  }
  if (data.tiktok) {
    const h = handle(data.tiktok);
    link('tiktok', copy.tiktok, `@${h}`, `https://www.tiktok.com/@${h}`);
  }
  if (onSaved) {
    rows.push({
      key: 'saved',
      icon: <VectorIcon name="like" size={ICON} color={iconColor} />,
      label: copy.savedRow,
      onPress: onSaved,
      a11y: copy.savedRow,
    });
  }
  if (!rows.length) return null;

  return (
    <View
      style={{
        borderRadius: 20,
        backgroundColor: theme.panel,
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 6,
        // A soft lift off the page, as the design draws it.
        shadowColor: '#000',
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
        elevation: 1,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: GAP, paddingBottom: 6 }}>
        <View style={{ width: ICON_COLUMN, alignItems: 'center' }}>
          {/* The system's plane points right on iOS and up on Android: both are turned to climb. */}
          <View style={{ transform: [{ rotate: Platform.OS === 'ios' ? '-45deg' : '45deg' }] }}>
            <Host matchContents pointerEvents="none" ignoreSafeArea="all">
              <NativeIcon source={icons.plane} size={ICON} color={iconColor} />
            </Host>
          </View>
        </View>
        <Text variant="headingSm" accessibilityRole="header" style={HEADING}>
          {copy.travelDetails}
        </Text>
      </View>
      {rows.map((row, i) => (
        <Fragment key={row.key}>
          {i > 0 ? (
            <View style={{ height: 1, marginLeft: ICON_COLUMN + GAP, backgroundColor: theme.border }} />
          ) : null}
          <DetailRow
            row={row}
            onDetail={() => setDetail({ title: row.label, items: row.pills ?? row.places ?? [] })}
          />
        </Fragment>
      ))}
      <DetailSheet detail={detail} onDismiss={() => setDetail(null)} />
    </View>
  );
}

function DetailRow({ row, onDetail }: { row: Row; onDetail: () => void }) {
  const theme = useTheme();
  const scale = useFontScale();
  const pills = row.pills;
  const places = row.places;
  const detail = Boolean(pills || places);
  // A row with details opens them in the sheet; a link or Saved activities goes where it goes.
  const onPress = row.onPress ?? (detail ? onDetail : undefined);

  // The name goes above at text sizes where both would be squeezed onto one line.
  const above = scale > 1.3 && (detail || Boolean(row.link));
  const pillHeight = Math.ceil(PILL_LINE * scale) + PILL_PAD * 2;

  const held = pills ? (
    // One line's height: the pills past the line's end are left out whole, and are in the sheet.
    <View style={{ maxHeight: pillHeight, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {pills.map((label, i) => (
          <View
            // Two entries can share a name; the position keeps their keys apart.
            key={`${i}-${label}`}
            style={{
              maxWidth: '100%',
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: PILL_PAD,
              backgroundColor: theme.panelPill,
            }}
          >
            <Text variant="bodyXs" numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  ) : places ? (
    // One place is named in full; several share the line by their first names.
    <Text variant="bodySm" numberOfLines={1}>
      {places.length === 1 ? places[0] : places.map(firstName).join(', ')}
    </Text>
  ) : row.link ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Text variant="bodySm" tone="primary" numberOfLines={1} style={{ flexShrink: 1 }}>
        {row.link}
      </Text>
      <Host matchContents pointerEvents="none" ignoreSafeArea="all">
        <NativeIcon source={icons.externalLink} size={12} color={theme.primary} />
      </Host>
    </View>
  ) : null;

  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: GAP, minHeight: 44, paddingVertical: 10 }}>
      <View style={{ width: ICON_COLUMN, alignItems: 'center', alignSelf: above ? 'flex-start' : 'center' }}>
        {row.icon}
      </View>
      {above ? (
        <View style={{ flex: 1, gap: 6 }}>
          <Text variant="labelSm" numberOfLines={1} style={LABEL}>
            {row.label}
          </Text>
          {held}
        </View>
      ) : (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: GAP }}>
          <Text variant="labelSm" numberOfLines={1} style={[LABEL, held ? { flexShrink: 0 } : { flex: 1 }]}>
            {row.label}
          </Text>
          {held ? <View style={{ flex: 1 }}>{held}</View> : null}
        </View>
      )}
      {onPress ? (
        <Host matchContents pointerEvents="none" ignoreSafeArea="all">
          <NativeIcon source={icons.chevronRight} size={12} color={theme.foreground} />
        </Host>
      ) : null}
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={row.a11y}>
        {content}
      </View>
    );
  }
  return (
    <TouchableOpacity
      activeOpacity={0.6}
      onPress={onPress}
      accessibilityRole={row.link ? 'link' : 'button'}
      accessibilityLabel={row.a11y}
      accessibilityHint={detail ? profileViewCopy.detailHint : undefined}
    >
      {content}
    </TouchableOpacity>
  );
}
