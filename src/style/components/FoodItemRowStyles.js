import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

export default StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: spacing.ms,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    ...shadows.soft,
  },
  rowPressed: {
    opacity: 0.92,
  },
  main: {
    flex: 1,
  },
  name: {
    ...typography.bodyBold,
    color: colors.ink,
    lineHeight: lineHeight.base,
  },
  subtitle: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  kcal: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.primaryDark,
    marginLeft: spacing.sm,
  },
  removeBtn: {
    marginLeft: spacing.sm,
    width: size.touch,
    height: size.touch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerSoft,
  },
  removeBtnPressed: {
    opacity: 0.7,
  },
});
