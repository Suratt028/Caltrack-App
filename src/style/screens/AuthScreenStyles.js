import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, contentWidth, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

export default StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.ml, paddingBottom: spacing.xl },
  page: { width: '100%', maxWidth: contentWidth.form, alignSelf: 'center', gap: spacing.lg },
  pageWide: { maxWidth: 1088, gap: spacing.xl },

  // Top row: logo, theme switch, shortcut to the preview
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 72, marginBottom: -spacing.sm },
  brandBadge: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { ...typography.h2, color: colors.ink },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minWidth: size.touch,
    minHeight: size.touch,
    paddingHorizontal: spacing.ms,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  headerPillText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primaryDark },

  // Desktop: preview on the left, form on the right
  columns: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.xxl },
  formColumn: { flex: 5, minWidth: 0 },
  previewColumn: { flex: 7, minWidth: 0 },

  formCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.ml, ...shadows.card },
  formCardWide: { padding: spacing.xl },
  eyebrow: { ...typography.h2, color: colors.primary, marginTop: spacing.ml, marginBottom: -spacing.md },
  title: { ...typography.h1, fontSize: fontSize.figure, lineHeight: lineHeight.figure, color: colors.ink, marginTop: spacing.ml },
  subtitle: { fontSize: fontSize.md, lineHeight: lineHeight.md, color: colors.inkMuted, marginTop: spacing.xs, marginBottom: spacing.ms },
  backLink: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm, minHeight: size.touch, paddingRight: spacing.sm },
  backText: { fontSize: fontSize.md, fontWeight: '600', color: colors.primary },
  mailTile: {
    width: size.control,
    height: size.control,
    borderRadius: radius.icon,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.ms,
  },

  fieldLabel: {
    ...typography.bodyBold,
    color: colors.ink,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    fontSize: fontSize.sm,
  },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.ms,
    fontSize: fontSize.base,
    color: colors.ink,
    minHeight: size.control,
  },
  inputWithIcon: { paddingLeft: spacing.xxl },
  inputIcon: { position: 'absolute', left: spacing.md, top: 14, zIndex: 1, pointerEvents: 'none' },
  inputWithButton: { paddingRight: spacing.xxl },
  showPassword: { position: 'absolute', top: 0, bottom: 0, right: spacing.xs, width: size.touch, alignItems: 'center', justifyContent: 'center' },
  inputError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  fieldError: {
    color: colors.danger,
    fontSize: fontSize.xs,
    fontWeight: '600',
    marginTop: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.ms,
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  rowEnd: {
    justifyContent: 'flex-end',
  },
  linkText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: fontSize.sm,
    marginLeft: spacing.xs,
  },
  // Pressable around a text link, so the tap area is full height.
  inlineLink: {
    minHeight: size.touch,
    justifyContent: 'center',
    marginVertical: -spacing.sm,
  },
  buttonGroup: {
    marginTop: spacing.md,
  },
  errorBox: {
    marginTop: spacing.md,
  },
  helperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.md },
  helperText: { fontSize: fontSize.xs, lineHeight: lineHeight.xs, color: colors.inkMuted },

  footer: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  footerText: { fontSize: fontSize.xs, lineHeight: lineHeight.xs, color: colors.inkMuted },
});
