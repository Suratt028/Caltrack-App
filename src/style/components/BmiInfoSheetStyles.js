import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  backdrop: {
    // absoluteFillObject is gone in RN 0.86+ (spreading it left the backdrop with no size on phones).
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  // Bottom sheet on phones; on wide screens it sits centred with a max width.
  sheetWrap: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: size.touch,
    height: 5,
    borderRadius: radius.bar,
    backgroundColor: colors.border,
    marginBottom: spacing.sm,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  title: {
    ...typography.h2,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  subtitle: {
    fontSize: fontSize.md,
    color: colors.inkMuted,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  formula: {
    backgroundColor: colors.mint,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  formulaMain: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  formulaWorked: {
    fontSize: fontSize.md,
    color: colors.inkMuted,
    marginTop: spacing.sm,
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: {
    ...typography.bodyBold,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: size.touch,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderRadius: radius.xs,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
  },
  rowName: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.ink,
  },
  rowRange: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  note: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.md,
  },
  button: {
    marginTop: spacing.lg,
  },
});
