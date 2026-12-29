import { StyleSheet } from 'react-native';
import { colors, contentWidth, fontSize, lineHeight, radius, size, spacing, typography } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    width: '100%',
    maxWidth: contentWidth.form,
    alignSelf: 'center',
    padding: spacing.ml,
    paddingBottom: spacing.lg,
  },
  title: {
    ...typography.display,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  subtitle: {
    ...typography.body,
    color: colors.inkMuted,
    lineHeight: lineHeight.base,
    marginBottom: spacing.sm,
  },
  last: {
    ...typography.bodyBold,
    fontSize: fontSize.sm,
    color: colors.ink,
    marginBottom: spacing.md,
  },
  field: {
    marginBottom: spacing.md,
  },
  label: {
    ...typography.bodyBold,
    fontSize: fontSize.sm,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.ms,
    fontSize: fontSize.lg,
    color: colors.ink,
    minHeight: size.control,
  },
  inputError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  fieldError: {
    color: colors.danger,
    fontSize: fontSize.xs,
    fontWeight: '600',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  banner: {
    marginBottom: spacing.md,
  },
  later: {
    marginTop: spacing.sm,
  },
  goals: {
    marginBottom: spacing.md,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.touch,
    gap: spacing.sm,
  },
  goalLabel: {
    ...typography.body,
    flex: 1,
    color: colors.ink,
  },
  goalBefore: {
    ...typography.body,
    color: colors.inkMuted,
  },
  goalAfter: {
    ...typography.bodyBold,
    color: colors.ink,
  },
});
