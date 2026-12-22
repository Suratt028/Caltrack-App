import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.h3,
    color: colors.ink,
  },
  infoBtn: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.ms,
    marginVertical: -spacing.sm,
  },

  // Figure + value
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  figureStage: {
    width: 128,
    height: 220,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    flex: 1,
    minWidth: 0,
  },
  valueLabel: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
  },
  value: {
    fontSize: fontSize.hero,
    lineHeight: lineHeight.hero,
    fontWeight: '800',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    fontSize: fontSize.sm,
    color: colors.inkFaint,
    marginTop: -spacing.xs,
    marginBottom: spacing.sm,
  },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  pillText: {
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  healthyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  healthyText: {
    flex: 1,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
  },
  healthyStrong: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.primaryDark,
    fontVariant: ['tabular-nums'],
  },

  // Zone band
  band: {
    marginBottom: spacing.md,
  },
  bandNames: {
    flexDirection: 'row',
    marginTop: spacing.sm,
  },
  bandName: {
    flex: 1,
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    textAlign: 'center',
    color: colors.inkMuted,
  },

  // Advice
  hintBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.ms,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  hintIcon: {
    marginTop: spacing.xxs,
  },
  hintText: {
    flex: 1,
    fontSize: fontSize.md,
    lineHeight: lineHeight.md,
    color: colors.inkMuted,
  },
  note: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.sm,
  },
});
