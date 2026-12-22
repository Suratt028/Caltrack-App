import { StyleSheet } from 'react-native';
import { colors, radius, spacing, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  wrap: {
    width: '100%',
  },
  headline: {
    fontSize: fontSize.md,
    lineHeight: lineHeight.md,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  // Today (left, accent) and the average day (right, grey), big numbers.
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  summaryValue: {
    fontSize: fontSize.figure,
    lineHeight: lineHeight.figure,
    fontWeight: '800',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  summaryValueMuted: {
    color: colors.inkFaint,
  },
  summaryUnit: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.inkFaint,
  },
  canvas: {
    width: '100%',
    minHeight: 210,
    marginTop: spacing.xs,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendLine: {
    width: 18,
    height: 3,
    borderRadius: radius.bar,
  },
  legendText: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
  },
  hint: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginTop: spacing.sm,
  },
});
