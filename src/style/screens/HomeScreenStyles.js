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
    ...typography.h2,
    color: colors.ink,
    marginBottom: spacing.ms,
  },
  dayStrip: {
    width: '100%',
    flexDirection: 'row',
    gap: spacing.xxs,
    marginBottom: spacing.ms,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    gap: spacing.xxs,
  },
  weekday: { ...typography.label, fontSize: fontSize.xs, color: colors.inkMuted },
  dayNumber: { ...typography.h3, color: colors.ink },
  activeDay: { backgroundColor: colors.primary },
  activeInk: { color: colors.white },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  loggedDot: { backgroundColor: colors.primary },
  activeDot: { backgroundColor: colors.white },
  dateSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.xs,
    marginBottom: spacing.xs,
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
  horizontalStats: {
    gap: spacing.sm,
    flexDirection: 'row',
    alignSelf: 'stretch',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  macroGrid: { gap: spacing.ms },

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

  flex: { flex: 1 },
  demo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  demoTitle: { ...typography.bodyBold, color: colors.primary },
  disclosure: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: size.touch,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  action: { flexGrow: 1, paddingHorizontal: spacing.ms },
  energyColumn: { flexDirection: 'column' },
  vertical: { flexDirection: 'column', alignItems: 'stretch' },
  /* Desktop */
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
    width: 360,
  },
  dateSwitcherDesktop: {
    width: '100%',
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
  latestCard: {
    backgroundColor: colors.mint,
    borderColor: colors.mint,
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

});
