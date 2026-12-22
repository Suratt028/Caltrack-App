import { StyleSheet } from 'react-native';
import { colors, radius, spacing, fontSize } from '../../theme/colors';

export default StyleSheet.create({
  base: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.button,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingVertical: spacing.ms,
    paddingHorizontal: spacing.md,
  },
  active: {
    borderColor: colors.primary,
    backgroundColor: colors.mint,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.5,
  },
  textWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  kcal: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.ink,
  },
  unit: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  macros: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  check: {
    marginLeft: spacing.sm,
  },
});
