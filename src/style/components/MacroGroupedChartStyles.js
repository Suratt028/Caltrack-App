import { StyleSheet } from 'react-native';
import { colors, radius, spacing, fontSize, shadows } from '../../theme/colors';

const PAD_LEFT = 34;

export default StyleSheet.create({
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendSwatch: {
    width: 9,
    height: 9,
    borderRadius: radius.bar,
  },
  legendText: {
    fontSize: fontSize.micro,
    color: colors.inkMuted,
  },
  canvas: {
    width: '100%',
    minHeight: 170,
    position: 'relative',
  },
  // Layers: band (0) < bars (1) < invisible hover targets (2) < popup (10).
  svgLayer: {
    position: 'relative',
    zIndex: 1,
  },
  hitTargets: {
    position: 'absolute',
    left: PAD_LEFT,
    top: 0,
    height: 170,
    flexDirection: 'row',
    zIndex: 2,
  },
  hitTarget: {
    flex: 1,
  },

  band: {
    position: 'absolute',
    zIndex: 0,
    borderRadius: radius.bar,
    backgroundColor: colors.surfaceMuted,
  },

  // Hover / tap popup (matches the web dashboard's daily calorie tooltip)
  tooltipWrap: {
    position: 'absolute',
    top: 0,
    zIndex: 10,
  },
  tooltip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.inner,
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.sm,
    ...shadows.popover,
  },
  tooltipDate: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.ink,
  },
  tooltipMuted: {
    fontSize: fontSize.sm,
    fontWeight: '400',
    color: colors.inkMuted,
  },
  tooltipKcal: {
    fontSize: fontSize.h2,
    fontWeight: '700',
    color: colors.ink,
    marginTop: spacing.xxs,
    fontVariant: ['tabular-nums'],
  },
  tooltipStatus: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
  },
  tooltipStatusOver: {
    color: colors.turmericDark,
  },
  tooltipMacros: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  tooltipMacro: {
    flex: 1,
    minWidth: 0,
  },
  tooltipMacroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  tooltipDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
  tooltipMacroValue: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  tooltipMacroGoal: {
    fontSize: fontSize.xs,
    color: colors.inkFaint,
  },
});
