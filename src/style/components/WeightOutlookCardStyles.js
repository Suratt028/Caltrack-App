import { StyleSheet } from 'react-native';
import { colors, radius, spacing, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  title: {
    ...typography.h3,
    color: colors.ink,
  },
  subtitle: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
    marginBottom: spacing.md,
  },
  stripHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.sm,
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.sm,
  },
  stripLabel: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.ink,
  },
  stripMissed: {
    fontSize: fontSize.sm,
    color: colors.turmericDark,
  },
  strip: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  dot: {
    flex: 1,
    height: 10,
    borderRadius: radius.bar,
  },
  dotOn: {
    backgroundColor: colors.primary,
  },
  dotOff: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  scenarios: {
    gap: spacing.ms,
  },
  scenariosRow: {
    flexDirection: 'row',
  },
  scenario: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // Equal widths side by side only. In a stacked column, Safari gives boxes with flex: 1 the
  // same height, and the taller text spills over its edge.
  scenarioBeside: {
    flex: 1,
    minWidth: 0,
  },
  scenarioPrimary: {
    borderColor: colors.primary,
    backgroundColor: colors.mint,
  },
  scenarioEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  scenarioHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  scenarioTitle: {
    flex: 1,
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.ink,
  },
  scenarioWeight: {
    fontSize: fontSize.figure,
    lineHeight: lineHeight.figure,
    fontWeight: '800',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  scenarioUnit: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    marginTop: spacing.xxs,
  },
  chipText: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  scenarioRange: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.sm,
    fontVariant: ['tabular-nums'],
  },
  scenarioCaption: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  note: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.md,
  },
});
