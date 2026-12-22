import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, contentWidth, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  progressWrap: {
    width: '100%',
    maxWidth: contentWidth.form,
    alignSelf: 'center',
    paddingHorizontal: spacing.ml,
    paddingTop: spacing.md,
  },
  progressTrack: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  progressDot: {
    flex: 1,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.mint,
  },
  progressDotActive: {
    backgroundColor: colors.primary,
  },
  progressLabel: {
    ...typography.caption,
    color: colors.primary,
    marginTop: spacing.sm,
    letterSpacing: 0.2,
  },
  content: {
    width: '100%',
    maxWidth: contentWidth.form,
    alignSelf: 'center',
    padding: spacing.ml,
    paddingTop: spacing.md,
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
    marginBottom: spacing.md,
    lineHeight: lineHeight.base,
  },
  bmiGuidance: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  bmiGuidanceTitle: {
    ...typography.bodyBold,
    color: colors.primaryDark,
    marginBottom: spacing.xs,
  },
  bmiGuidanceText: {
    ...typography.body,
    color: colors.ink,
    lineHeight: lineHeight.base,
  },
  bmiGuidanceNote: {
    ...typography.caption,
    color: colors.inkMuted,
    lineHeight: lineHeight.xs,
    marginTop: spacing.sm,
  },
  goalPrompt: {
    ...typography.bodyBold,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  fieldLabel: {
    ...typography.bodyBold,
    color: colors.ink,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    fontSize: fontSize.sm,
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
  fieldBlock: {
    marginBottom: spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.ms,
    minHeight: 64,
  },
  optionPressed: {
    opacity: 0.9,
  },
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionLabel: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.ink,
  },
  optionLabelSelected: {
    color: colors.primaryDark,
  },
  optionSub: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginTop: spacing.xs,
    lineHeight: lineHeight.sm,
  },
  radio: {
    width: 24,
    height: 24,
    marginLeft: spacing.ms,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    opacity: 1,
  },
  footer: {
    width: '100%',
    maxWidth: contentWidth.form,
    alignSelf: 'center',
    paddingHorizontal: spacing.ml,
    paddingBottom: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  requirementHint: {
    ...typography.body,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginBottom: spacing.sm,
    lineHeight: lineHeight.sm,
  },
});
