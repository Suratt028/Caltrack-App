import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  iconCircle: {
    width: size.controlLg,
    height: size.controlLg,
    borderRadius: radius.icon,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.h3,
    color: colors.ink,
    textAlign: 'center',
  },
  message: {
    ...typography.body,
    color: colors.inkMuted,
    textAlign: 'center',
    lineHeight: lineHeight.base,
    marginTop: spacing.xs,
  },
  action: {
    marginTop: spacing.md,
    minHeight: size.touch,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.button,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPressed: {
    opacity: 0.9,
  },
  actionText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: fontSize.md,
  },
});
