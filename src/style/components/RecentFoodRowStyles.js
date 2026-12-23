import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

export default StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingRight: spacing.ms,
    marginBottom: spacing.sm,
    ...shadows.soft,
  },
  main: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
  },
  pressed: {
    opacity: 0.7,
  },
  name: {
    ...typography.bodyBold,
    color: colors.ink,
    lineHeight: lineHeight.base,
  },
  detail: {
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  repeat: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minWidth: 72,
    minHeight: size.touch,
    paddingHorizontal: spacing.ms,
    borderRadius: radius.pill,
    backgroundColor: colors.mint,
  },
  repeatText: {
    ...typography.label,
    color: colors.primary,
  },
});
