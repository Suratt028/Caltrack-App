import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.ms,
    paddingTop: spacing.ml,
    paddingBottom: spacing.xxl,
  },

  /* ------------------------------- header -------------------------------- */
  summaryHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm,
  },
  greetingSmall: { ...typography.label, color: colors.inkMuted },
  summaryTitle: { ...typography.display, color: colors.ink },
  profileButton: {
    width: size.touch, height: size.touch, borderRadius: radius.pill,
    backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center',
  },
  metricHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flex: 1 },
  metricTitle: { ...typography.h3, color: colors.ink, flexShrink: 1 },
  nutrientRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.ms,
  },
  weekBars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs, height: 38 },
  weekBar: { width: 7, borderRadius: radius.bar },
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
    gap: spacing.xxs,
  },
  weekday: { ...typography.label, fontSize: fontSize.xs, color: colors.inkMuted },
  dayNumber: { ...typography.bodyBold, color: colors.ink, textAlign: 'center', width: '100%', maxWidth: 48, borderRadius: radius.pill, overflow: 'hidden', paddingVertical: spacing.xs },
  activeDay: { backgroundColor: colors.primary },
  activeInk: { color: colors.white },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  loggedDot: { backgroundColor: colors.primary },
  dateSwitcher: {
    alignSelf: 'center', width: '100%', maxWidth: 260,
    flexDirection: 'row',
    alignItems: 'center',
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
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  goalStat: { borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.sm },
  energyStats: {
    borderRightWidth: 1,
    borderColor: colors.border,
    paddingRight: spacing.sm,
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
  },
  statLabel: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
  },
  statValue: {
    fontSize: fontSize.figure,
    fontWeight: '800',
    color: colors.primary,
    marginTop: spacing.xxs,
  },
  statValueSm: {
    fontSize: fontSize.h3,
    fontWeight: '700',
    color: colors.ink,
    marginTop: spacing.xxs,
  },
  statUnit: {
    fontSize: fontSize.base,
    fontWeight: '700',
  },
  horizontalStats: {
    gap: spacing.sm,
    flexDirection: 'row',
    alignSelf: 'stretch',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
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
  action: { flexGrow: 1, paddingHorizontal: spacing.sm },
  scanAction: { backgroundColor: colors.mint, borderColor: colors.mint },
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
