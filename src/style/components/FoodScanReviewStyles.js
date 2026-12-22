import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  title: {
    ...typography.h3,
    color: colors.ink,
  },
  helper: {
    ...typography.body,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    lineHeight: lineHeight.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  pressed: {
    opacity: 0.75,
  },

  /* ------------------------------ item card ------------------------------ */
  itemCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  itemCardExcluded: {
    backgroundColor: colors.surfaceMuted,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.touch,
  },
  indexBadge: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexBadgeText: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.primary,
  },
  itemHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  itemTitle: {
    ...typography.h3,
    color: colors.ink,
  },
  itemMeta: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  label: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.inkMuted,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },

  /* -------------------------------- chips -------------------------------- */
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: size.touch,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipDashed: {
    borderStyle: 'dashed',
    borderColor: colors.inkFaint,
    backgroundColor: 'transparent',
  },
  chipText: {
    fontSize: fontSize.md,
    color: colors.ink,
    flexShrink: 1,
  },
  chipTextSelected: {
    color: colors.white,
    fontWeight: '700',
  },
  chipTextLink: {
    color: colors.primary,
    fontWeight: '600',
  },

  /* -------------------------------- search ------------------------------- */
  searchBlock: {
    marginTop: spacing.sm,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.base,
    color: colors.ink,
  },
  inputInvalid: {
    borderColor: colors.danger,
  },
  searchInput: {
    flex: 1,
    minHeight: size.touch,
  },
  searchBtn: {
    minWidth: size.controlLg,
    minHeight: size.touch,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    marginLeft: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchResult: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: spacing.sm,
    minHeight: size.control,
    justifyContent: 'center',
  },
  searchResultName: {
    color: colors.ink,
    fontWeight: '700',
    fontSize: fontSize.md,
  },
  searchResultMeta: {
    color: colors.inkMuted,
    fontSize: fontSize.sm,
    marginTop: spacing.xxs,
  },
  searchError: {
    color: colors.inkMuted,
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
  },

  /* ------------------------------- portion ------------------------------- */
  portionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  portionChip: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portionChipText: {
    fontSize: fontSize.base,
    color: colors.ink,
  },
  gramsBox: {
    flex: 1,
    minWidth: 72,
    height: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.ms,
    backgroundColor: colors.surface,
  },
  gramsInput: {
    flex: 1,
    minWidth: 0,
    fontSize: fontSize.base,
    color: colors.ink,
    textAlign: 'right',
    paddingVertical: 0,
  },
  gramsUnit: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginLeft: spacing.xs,
  },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemMacros: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
  },
  itemKcal: {
    fontSize: fontSize.h2,
    fontWeight: '800',
    color: colors.ink,
  },
  itemKcalUnit: {
    fontSize: fontSize.sm,
    fontWeight: '400',
    color: colors.inkMuted,
  },

  /* ------------------------------- actions ------------------------------- */
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: size.control,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    marginBottom: spacing.md,
  },
  addBtnText: {
    color: colors.primaryDark,
    fontWeight: '700',
    fontSize: fontSize.md,
    marginLeft: spacing.xs,
  },
  totalsCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  totalsHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  totalsTitle: {
    ...typography.label,
    fontSize: fontSize.md,
    color: colors.primaryDark,
  },
  totalsKcal: {
    fontSize: fontSize.h1,
    fontWeight: '800',
    color: colors.ink,
  },
  totalsKcalUnit: {
    fontSize: fontSize.md,
    fontWeight: '400',
    color: colors.inkMuted,
  },
  totalsMacroRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  macroItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  macroDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    marginRight: spacing.sm,
  },
  macroText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.ink,
  },
  cancelBtn: {
    minHeight: size.control,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  cancelText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  errorBlock: {
    marginBottom: spacing.sm,
  },
});
