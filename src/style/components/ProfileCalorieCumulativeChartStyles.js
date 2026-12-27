import { StyleSheet } from 'react-native';
import { colors, spacing, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  wrap: {
    width: '100%',
  },
  // Today (left, accent) and the average day (right, grey), big numbers.
  metricLabel: { fontSize: fontSize.xs, color: colors.inkMuted, fontWeight: '600' },
  comparison: { borderLeftWidth: 1, borderColor: colors.border, paddingLeft: spacing.md, flexGrow: 1 },
  total: { flexGrow: 1 },
  summaryRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'baseline',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  summaryValue: {
    fontSize: fontSize.h1,
    lineHeight: lineHeight.figure,
    fontWeight: '800',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  summaryValueMuted: {
    color: colors.inkFaint,
  },
  summaryUnit: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.inkFaint,
  },
  canvas: {
    width: '100%',
    minHeight: 180,
    marginTop: spacing.xs,
  },
  hint: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginTop: spacing.sm,
  },
});
