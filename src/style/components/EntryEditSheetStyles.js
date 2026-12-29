import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  hidden: { display: 'none' },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  title: {
    ...typography.h2,
    color: colors.ink,
  },
  name: {
    ...typography.bodyBold,
    lineHeight: lineHeight.base,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  label: {
    ...typography.label,
    color: colors.inkMuted,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  input: {
    minHeight: size.control,
    paddingHorizontal: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.surfaceMuted,
    fontSize: fontSize.lg,
    color: colors.ink,
  },
  amount: {
    marginTop: spacing.md,
  },
  total: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.mint,
  },
  totalKcal: {
    ...typography.h2,
    color: colors.ink,
  },
  totalMacros: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  error: {
    marginTop: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  action: {
    flex: 1,
  },
  remove: { minHeight: size.control, marginTop: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  removePressed: { opacity: 0.6 },
  removeText: { fontSize: fontSize.lg, fontWeight: '600', color: colors.danger },
});
