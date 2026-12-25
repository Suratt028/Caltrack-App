import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, contentWidth, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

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
  backBtn: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPressed: {
    opacity: 0.75,
    backgroundColor: colors.mint,
  },

  // Food identity card
  identityName: {
    ...typography.h3,
    color: colors.ink,
  },
  identityServing: {
    ...typography.bodyBold,
    color: colors.primaryDark,
    marginTop: spacing.xs,
  },
  identityMeta: {
    fontSize: fontSize.sm,
    fontWeight: '400',
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  identityKcal: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.primaryDark,
    marginTop: spacing.sm,
  },

  // Controls card
  sectionCard: {
    marginTop: spacing.md,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  mealWrap: {
    marginBottom: spacing.md,
  },
  unitLabel: {
    marginTop: spacing.md,
  },
  eggSizeSection: {
    marginTop: spacing.md,
  },
  eggSizeOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  eggSizeOption: {
    minWidth: 66,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  eggSizeOptionSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  eggSizeOptionText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  eggSizeOptionGrams: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
  },
  eggSizeOptionTextSelected: {
    color: colors.primaryDark,
    fontWeight: '700',
  },

  // Live calculation card
  calcCard: {
    marginTop: spacing.md,
    backgroundColor: colors.mint,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.ml,
    ...shadows.soft,
  },
  calcLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primaryDark,
  },
  calcKcalRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: spacing.xs,
  },
  calcKcal: {
    ...typography.stat,
    color: colors.ink,
  },
  calcKcalUnit: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.primaryDark,
    marginLeft: spacing.sm,
    marginBottom: spacing.sm,
  },
  calcMacros: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.primaryDark,
    marginTop: spacing.sm,
  },
  calcNote: {
    fontSize: fontSize.xs,
    fontWeight: '400',
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },

  hint: {
    fontSize: fontSize.xs,
    fontWeight: '400',
    color: colors.inkMuted,
    lineHeight: lineHeight.xs,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  confirmBtn: {
    width: '100%',
  },
});
