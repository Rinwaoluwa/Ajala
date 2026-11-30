import { TouchableOpacity, View } from 'react-native';

import { fontFamily } from '@shared/theme';

import { Avatar } from '../display/Avatar';
import { SvgIcon } from '../ui/SvgIcon';
import { Text } from '../ui/Text';

/**
 * Who posted it, at the head of a post's list card (`PostListCard`'s `host`):
 * their photo and name, with the tick when they are verified. Tapping it opens
 * their profile; the rest of the card still opens the post.
 *
 * One line: a long name ends in "…". The card puts the type's tag straight
 * after it and keeps its corner (the feed's ⋯) clear at the right.
 */
export type PostHostProps = {
  name: string;
  avatarUrl: string | null;
  verified?: boolean;
  onPress: () => void;
  /** Read out for the row: "Posted by Ada. Opens their profile". */
  accessibilityLabel: string;
};

const PHOTO = 32;
const NAME = { fontFamily: fontFamily.body.semibold, fontWeight: undefined } as const;

export function PostHost({ name, avatarUrl, verified = false, onPress, accessibilityLabel }: PostHostProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.6}
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <Avatar name={name} uri={avatarUrl} size={PHOTO} />
      <View style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Text variant="labelSm" numberOfLines={1} style={[NAME, { flexShrink: 1 }]}>
          {name}
        </Text>
        {verified ? <SvgIcon name="check" size={14} /> : null}
      </View>
    </TouchableOpacity>
  );
}
