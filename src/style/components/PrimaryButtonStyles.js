import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, shadows } from '../../theme/colors';

export default StyleSheet.create({
  base: {
    borderRadius: radius.button,
    minHeight: size.controlLg,
    paddingVertical: spacing.ms,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.soft,
  },
  compact: {
    minHeight: size.touch,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  solid: {
    backgroundColor: colors.primary,
    ...shadows.button,
  },
  outline: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.985 }] },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { marginRight: spacing.sm },
  text: { fontSize: fontSize.base, fontWeight: '700' },
  textSolid: { color: colors.white },
  textOutline: { color: colors.ink },
});
