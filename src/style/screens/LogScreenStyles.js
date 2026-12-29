import { StyleSheet } from 'react-native';
import { colors, contentWidth, radius, spacing, size, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    width: '100%',
    maxWidth: contentWidth.form,
    alignSelf: 'center',
    paddingHorizontal: spacing.ml,
    paddingTop: spacing.ml,
    paddingBottom: spacing.xxl,
  },
  pastDay: {
    marginBottom: spacing.md,
  },
  mealWrap: {
    marginBottom: spacing.md,
  },

  // Under the text box
  sentenceHint: {
    marginTop: spacing.sm,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
  },
  splitError: {
    marginTop: spacing.sm,
  },

  focusWrap: {
    marginBottom: spacing.lg,
  },
  focusHint: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.sm,
  },

  // Results
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.sm,
  },
  resultsTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.ink,
  },
  similarHeading: {
    paddingHorizontal: spacing.xs,
  },
  resultsCount: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.md,
    padding: spacing.ml,
    ...shadows.soft,
  },
  loadingText: {
    fontSize: fontSize.md,
    fontWeight: '400',
    color: colors.inkMuted,
  },
  emptyCard: {
    padding: spacing.xs,
  },

  // Quick picks (recent / popular) before typing
  repeatNotice: {
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minHeight: size.touch,
    maxWidth: '100%',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.pill,
  },
  chipPressed: {
    backgroundColor: colors.mint,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.ink,
  },
  quickPickHint: {
    fontSize: fontSize.sm,
    fontWeight: '400',
    color: colors.inkMuted,
    marginTop: spacing.md,
    paddingHorizontal: spacing.xs,
    lineHeight: lineHeight.sm,
  },

  // Add manually
  formHint: {
    color: colors.inkMuted,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  inputGroup: {
    marginBottom: spacing.sm,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  manualInput: {
    minHeight: size.touch,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.base,
    color: colors.ink,
    textAlignVertical: 'center',
  },
  manualActions: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  actionGap: {
    marginRight: spacing.sm,
  },

  // Bottom info notice
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.mint,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  noticeIcon: {
    marginTop: spacing.xxs,
  },
  noticeTextCol: {
    flex: 1,
    minWidth: 0,
  },
  noticeText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.primaryDark,
  },
  noticeSub: {
    fontSize: fontSize.xs,
    fontWeight: '400',
    color: colors.inkMuted,
    marginTop: spacing.xs,
    lineHeight: lineHeight.xs,
  },
});
