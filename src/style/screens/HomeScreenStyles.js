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

  /* ------------------------------- header -------------------------------- */
  greetingSmall: {
    ...typography.body,
    color: colors.inkMuted,
    marginBottom: spacing.sm,
  },
  dateSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.xs,
    marginBottom: spacing.md,
  },
  dateArrow: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenter: {
    flex: 1,
    alignItems: 'center',
  },
  dateTitle: {
    ...typography.h3,
    color: colors.ink,
  },
  dateText: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
  },
  backToToday: {
    alignSelf: 'center',
    minHeight: size.touch,
    justifyContent: 'center',
    marginTop: -spacing.sm,
    marginBottom: spacing.sm,
  },
  leafBtnPressed: {
    opacity: 0.75,
  },
  banner: {
    marginBottom: spacing.md,
  },

  /* ------------------------------ shared --------------------------------- */
  block: {
    marginBottom: spacing.md,
  },
  mintCard: {
    backgroundColor: colors.mint,
    borderColor: colors.mint,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.ink,
  },
  linkText: {
    ...typography.label,
    fontSize: fontSize.xs,
    color: colors.primary,
  },

  /* ---------------------------- energy card ------------------------------ */
  energyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  // Pressable around the header's text link: full tap height, same header height.
  headerLink: {
    minHeight: size.touch,
    justifyContent: 'center',
    paddingLeft: spacing.sm,
    marginVertical: -spacing.sm,
  },
  energyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  energyStats: {
    flex: 1,
    minWidth: 0,
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  statLabel: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
  },
  statValue: {
    fontSize: fontSize.value,
    fontWeight: '800',
    color: colors.ink,
    marginTop: spacing.xxs,
  },
  statValueSm: {
    fontSize: fontSize.h3,
    fontWeight: '700',
    color: colors.ink,
    marginTop: spacing.xxs,
  },
  statUnit: {
    fontSize: fontSize.xs,
    fontWeight: '400',
    color: colors.inkMuted,
  },
  overText: {
    ...typography.label,
    fontSize: fontSize.sm,
    color: colors.carbStrong,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  macroGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  macroCell: {
    flex: 1,
    minWidth: 0,
  },
  // Desktop left column is narrow: one macro per row reads better.
  macroGridStacked: {
    flexDirection: 'column',
    gap: spacing.md,
  },

  /* ----------------------------- no-goal cards --------------------------- */
  sproutTile: {
    width: size.control,
    height: size.control,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  noGoalTitle: {
    ...typography.h3,
    color: colors.ink,
    marginTop: spacing.xs,
  },
  noGoalDesc: {
    ...typography.body,
    fontSize: fontSize.md,
    color: colors.primaryDark,
    lineHeight: lineHeight.md,
    marginTop: spacing.xs,
  },
  noGoalCta: {
    marginTop: spacing.md,
    alignSelf: 'stretch',
  },
  bigKcal: {
    fontSize: fontSize.display,
    fontWeight: '800',
    color: colors.ink,
    marginTop: spacing.sm,
  },
  bigKcalUnit: {
    fontSize: fontSize.md,
    fontWeight: '400',
    color: colors.inkMuted,
  },
  explainText: {
    ...typography.body,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    lineHeight: lineHeight.sm,
    marginTop: spacing.sm,
  },

  /* --------------------------- food today list --------------------------- */
  foodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.sm,
  },
  countText: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
  },
  mealGroup: {
    marginBottom: spacing.md,
  },
  // One card per meal; rows inside are split by hairlines.
  mealList: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  mealGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.touch,
    marginBottom: spacing.xs,
    paddingLeft: spacing.xs,
  },
  mealGroupTitle: {
    ...typography.bodyBold,
    flex: 1,
    color: colors.ink,
  },
  mealGroupEmpty: {
    fontSize: fontSize.sm,
    fontWeight: '400',
    color: colors.inkMuted,
  },
  mealGroupKcal: {
    ...typography.label,
    color: colors.inkMuted,
  },
  copyMeal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.touch,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.mint,
  },
  copyMealText: {
    ...typography.label,
    flex: 1,
    color: colors.primary,
  },
  mealNotice: {
    marginBottom: spacing.sm,
  },
  mealAddBtn: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.sm,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* ---------------------------- reflective card -------------------------- */
  reflectBody: {
    ...typography.body,
    fontSize: fontSize.md,
    color: colors.primaryDark,
    lineHeight: lineHeight.md,
    marginTop: spacing.sm,
  },
  reflectHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },

  /* ------------------------- desktop two-column ------------------------- */
  // Figma "CalTrack · Desktop web home": header, then energy/pattern/goal on
  // the left and "มื้อต่อไป" + latest meal + today's food on the right.
  contentDesktop: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  desktopHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.lg,
    marginBottom: spacing.lg,
  },
  desktopHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  desktopGreeting: {
    ...typography.h1,
    color: colors.ink,
  },
  desktopSubtitle: {
    fontSize: fontSize.md,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  desktopDayNav: {
    alignItems: 'flex-end',
  },
  dateSwitcherDesktop: {
    minWidth: 280,
    marginBottom: 0,
    borderWidth: 1,
    borderColor: colors.border,
  },
  desktopGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.lg,
  },
  desktopLeft: {
    flex: 5,
    minWidth: 0,
  },
  desktopRight: {
    flex: 7,
    minWidth: 0,
  },
  desktopTopRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
  },
  desktopNextCol: {
    flex: 3,
    minWidth: 0,
  },
  desktopLatestCol: {
    flex: 2,
    minWidth: 0,
  },

  // "มื้อต่อไป บันทึกได้ง่าย ๆ"
  nextCard: {
    flex: 1,
  },
  nextTitle: {
    ...typography.h2,
    color: colors.ink,
  },
  nextBody: {
    fontSize: fontSize.md,
    lineHeight: lineHeight.md,
    color: colors.inkMuted,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  nextPrimary: {
    marginBottom: spacing.sm,
  },
  nextSecondary: {
    marginBottom: spacing.sm,
  },
  nextLatest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  nextLatestText: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
  },

  // Latest meal
  latestCard: {
    flex: 1,
    justifyContent: 'center',
  },
  latestMeta: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
  },
  latestName: {
    ...typography.h3,
    color: colors.ink,
    marginTop: spacing.xs,
  },
  latestDetail: {
    fontSize: fontSize.md,
    color: colors.ink,
    marginTop: spacing.sm,
    fontVariant: ['tabular-nums'],
  },
  latestNote: {
    fontSize: fontSize.sm,
    color: colors.primary,
    marginTop: spacing.xs,
  },

  // Profile goal
  goalLine: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.ink,
    marginTop: spacing.sm,
  },
  goalSub: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  goalLink: {
    minHeight: size.touch,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
