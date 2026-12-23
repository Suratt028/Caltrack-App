import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize } from '../../theme/colors';

export default StyleSheet.create({
  base: {
    borderRadius: radius.button,
    minHeight: size.controlLg,
    paddingVertical: spacing.ms,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    minHeight: size.touch,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  solid: {
    backgroundColor: colors.primary,
  },
  outline: {
    backgroundColor: colors.mint,
  },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { marginRight: spacing.sm },
  trailingIcon: { marginLeft: spacing.sm },
  text: { fontSize: fontSize.lg, fontWeight: '600' },
  textSolid: { color: colors.white },
  textOutline: { color: colors.primary },
});
