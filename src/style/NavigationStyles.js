import { Platform, StyleSheet } from 'react-native';
import { colors, radius, spacing, fontSize, lineHeight, shadows } from '../theme/colors';

// Floats over the page. Web can blur what is behind it; without blur it is solid.
const tabFill = Platform.OS === 'web'
  ? { backgroundColor: colors.tabTint, backdropFilter: 'blur(20px) saturate(1.6)' }
  : { backgroundColor: colors.surface };

export default StyleSheet.create({
  tabBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    ...tabFill,
    position: 'absolute',
    paddingTop: spacing.sm,
    boxShadow: 'none',
    elevation: 0,
  },
  // The default label box cuts off Thai tone marks under the icon.
  tabLabel: { fontSize: fontSize.micro, lineHeight: lineHeight.micro, fontWeight: '600', marginTop: spacing.xxs },
  tabIcon: { width: 56, height: 28, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  scanButton: {
    width: 54,
    height: 54,
    flexShrink: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -spacing.ml,
    borderWidth: 4,
    borderColor: colors.surface,
    ...shadows.button,
  },
});
