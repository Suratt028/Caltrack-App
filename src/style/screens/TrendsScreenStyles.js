import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.ml,
    paddingTop: spacing.ml,
    paddingBottom: spacing.xxl,
  },

  // Range picker + date navigator
  controlsRow: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  controlsRowWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  segmentWrap: {
    width: '100%',
    maxWidth: 320,
  },
  navigator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  navigatorWide: {
    flex: 1,
  },
  navBtn: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.icon,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnPressed: {
    backgroundColor: colors.mint,
  },
  navBtnDisabled: {
    opacity: 0.4,
  },
  navLabel: {
    ...typography.label,
    flex: 1,
    textAlign: 'center',
    color: colors.inkMuted,
  },

  // Custom range card
  customCard: {
    marginBottom: spacing.md,
  },
  customRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  fieldWrap: {
    flexGrow: 1,
    flexBasis: 130,
  },
  fieldLabel: {
    ...typography.caption,
    color: colors.inkMuted,
    marginBottom: spacing.xs,
  },
  fieldInput: {
    minHeight: size.touch,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.sm,
    fontSize: fontSize.md,
    color: colors.ink,
  },
  customHint: {
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    color: colors.inkMuted,
    marginTop: spacing.sm,
  },

  // Insufficient state + CTA
  tipCard: {
    marginBottom: spacing.md,
  },
  cta: {
    marginBottom: spacing.md,
  },

  // Mint summary + reminder cards
  mintCard: {
    backgroundColor: colors.mint,
    borderColor: colors.mint,
    marginBottom: spacing.md,
  },
  summaryHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  mintLabel: {
    ...typography.label,
    color: colors.inkMuted,
    flexShrink: 1,
  },
  chip: {
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  chipText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  summaryValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  summaryValue: {
    ...typography.display,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  summaryUnit: {
    ...typography.body,
    color: colors.inkMuted,
  },
  mintNote: {
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  reminderTitle: {
    ...typography.h3,
    color: colors.ink,
  },
  reminderBody: {
    ...typography.body,
    lineHeight: lineHeight.base,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },

  // Stat cards
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  statCard: {
    flexBasis: '100%',
    flexGrow: 1,
  },
  statCardWide: {
    flexBasis: '30%',
    flexGrow: 1,
  },

  // Chart cards
  chartCard: {
    marginBottom: spacing.md,
  },
  cardTitle: {
    ...typography.h3,
    color: colors.ink,
    marginBottom: spacing.xs,
  },
  cardSubtitle: {
    ...typography.body,
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    color: colors.inkMuted,
    marginBottom: spacing.sm,
  },
  cardNote: {
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    color: colors.inkMuted,
    marginBottom: spacing.sm,
  },
  cardBody: {
    ...typography.body,
    lineHeight: lineHeight.base,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  selectedDay: {
    ...typography.body,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.sm,
  },

  // Table card

  // Weight feature card
  weightCard: {
    marginBottom: spacing.md,
  },
  // Desktop header: title on the left, today's date chip on the right.
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginTop: spacing.xs,
  },
  dateChipText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.ink,
  },
  // Card title with a small right-aligned meta (e.g. the goal).
  cardHeadRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardMeta: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
  },
  reminderHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  // Desktop: weight and BMI cards side by side.
  twoCol: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  twoColItem: {
    flex: 1,
    minWidth: 0,
  },
  chartWrap: {
    width: '100%',
    marginTop: spacing.sm,
    alignItems: 'center',
  },
  weightInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  weightInput: {
    flex: 1,
    minWidth: 0, // a web input won't shrink below its default width otherwise
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.ms,
    fontSize: fontSize.base,
    color: colors.ink,
    marginRight: spacing.sm,
    minHeight: size.control,
  },
  weightButton: {
    minWidth: 104,
  },
  bannerSpacing: {
    marginTop: spacing.sm,
  },
});
