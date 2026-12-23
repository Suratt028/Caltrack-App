import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: spacing.ml,
    paddingTop: spacing.ml,
    paddingBottom: spacing.xxl,
  },
  mealWrap: {
    maxWidth: 340,
    marginBottom: spacing.md,
  },

  // Search field
  searchWrap: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.controlLg,
    backgroundColor: colors.card,
    borderRadius: radius.input,
    marginBottom: spacing.lg,
    ...shadows.soft,
  },
  searchIcon: {
    position: 'absolute',
    left: 14,
    top: 14,
    zIndex: 2,
  },
  searchInput: {
    flex: 1,
    borderRadius: radius.input, // so the web focus ring follows the box
    minHeight: size.control,
    paddingVertical: spacing.ms,
    paddingLeft: size.touch,
    paddingRight: spacing.xxl,
    fontSize: fontSize.base,
    color: colors.ink,
    textAlignVertical: 'center',
  },
  clearBtn: {
    position: 'absolute',
    right: 2,
    top: 2,
    width: size.touch,
    height: size.touch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  clearBtnPressed: {
    backgroundColor: colors.mint,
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
  quickPickTitle: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.inkMuted,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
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
  manualSection: {
    marginTop: spacing.lg,
  },
  manualToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.md,
    padding: spacing.md,
    ...shadows.soft,
  },
  manualTogglePressed: {
    borderColor: colors.primary,
    opacity: 0.95,
  },
  manualTile: {
    width: 40,
    height: 40,
    borderRadius: radius.icon,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualTextCol: {
    flex: 1,
    minWidth: 0,
    marginHorizontal: spacing.sm,
  },
  manualTitle: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.ink,
  },
  manualSubtitle: {
    fontSize: fontSize.xs,
    fontWeight: '400',
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  chevron: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronOpen: {
    transform: [{ rotate: '90deg' }],
  },
  manualForm: {
    marginTop: spacing.sm,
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
