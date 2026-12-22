import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography, contentWidth } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.ml,
    paddingTop: spacing.ml,
    paddingBottom: spacing.xxl,
    maxWidth: contentWidth.form,
    width: '100%',
    alignSelf: 'center',
  },
  // Desktop: use the screen width, two columns side by side.
  contentDesktop: {
    maxWidth: contentWidth.page,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.lg,
  },
  column: {
    flex: 1,
    minWidth: 0,
  },
  // The right column's first card carries cardSpacing; line its top up with the left one.
  columnRight: {
    marginTop: -spacing.md,
  },
  // ----- Name card -----
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatar: {
    width: size.control,
    height: size.control,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: fontSize.h2,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  identityInfo: {
    flex: 1,
  },
  identityName: {
    ...typography.h3,
    color: colors.ink,
  },
  identityMeta: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.inkMuted,
    marginBottom: spacing.xs,
  },
  nameInput: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.ms,
    minHeight: size.control,
    fontSize: fontSize.lg,
    color: colors.ink,
  },
  // ----- Shared section pieces -----
  cardSpacing: {
    marginTop: spacing.md,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.ink,
    marginBottom: spacing.xs,
  },
  sectionHint: {
    ...typography.body,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    lineHeight: lineHeight.sm,
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.ms,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  label: {
    color: colors.ink,
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  value: {
    color: colors.inkMuted,
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.ms,
    minHeight: size.control,
    fontSize: fontSize.lg,
    color: colors.ink,
    marginTop: spacing.xs,
  },
  inputError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  inputHint: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  inputHintError: {
    color: colors.danger,
    fontWeight: '600',
  },
  activityInputs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  activityInputWrap: {
    flex: 1,
    minWidth: 140,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.ms,
    minHeight: 56,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionRowLast: {
    borderBottomWidth: 0,
  },
  optionTextWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  optionText: {
    fontSize: fontSize.md,
    color: colors.ink,
    fontWeight: '700',
  },
  optionSub: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
    lineHeight: lineHeight.xs,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  // ----- Goal card -----
  goalSummary: {
    backgroundColor: colors.mint,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  goalMacroRow: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.primaryDark,
    marginTop: spacing.xs,
  },
  goalNote: {
    fontSize: fontSize.xs,
    color: colors.primaryDark,
    marginTop: spacing.sm,
    lineHeight: lineHeight.xs,
  },
  previewHint: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    marginTop: spacing.sm,
    lineHeight: lineHeight.xs,
  },
  placeholderCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  placeholderIcon: {
    marginTop: spacing.xxs,
    marginRight: spacing.sm,
  },
  placeholderTextWrap: {
    flex: 1,
  },
  placeholderTitle: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.ink,
  },
  placeholderBody: {
    fontSize: fontSize.md,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
    lineHeight: lineHeight.md,
  },
  legend: {
    ...typography.label,
    color: colors.inkMuted,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  presetItem: {
    flexBasis: '48%',
    flexGrow: 1,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  actionBtn: {
    flexBasis: '46%',
    flexGrow: 1,
  },
  savedWrap: {
    marginTop: spacing.md,
  },
  activityHint: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    marginTop: spacing.sm,
    lineHeight: lineHeight.xs,
  },
  // ----- Support -----
  supportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: size.control,
  },
  supportLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  supportText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.ink,
    flex: 1,
  },
  // ----- Footer actions -----
  footerActions: {
    marginTop: spacing.lg,
    alignItems: 'stretch',
  },
  footerBtn: {
    marginBottom: spacing.sm,
  },
  resetBtn: {
    minHeight: size.control,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginBottom: spacing.sm,
  },
  resetBtnPressed: {
    opacity: 0.85,
  },
  resetText: {
    color: colors.danger,
    fontWeight: '700',
    fontSize: fontSize.md,
  },
  footerHint: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
    lineHeight: lineHeight.xs,
  },
});
