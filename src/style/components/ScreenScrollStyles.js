import { Platform, StyleSheet } from 'react-native';
import { colors, spacing, size, typography } from '../../theme/colors';

// Web can blur what is behind the bar; without blur the bar has to be solid.
const barFill = Platform.OS === 'web'
  ? { backgroundColor: colors.barTint, backdropFilter: 'blur(18px) saturate(1.6)' }
  : { backgroundColor: colors.bg };

export default StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: size.touch,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    zIndex: 5,
    ...barFill,
  },
  barPress: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  barTitle: { ...typography.h3, fontWeight: '600', color: colors.ink },
});
