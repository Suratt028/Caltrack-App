import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

export default StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingVertical: spacing.ms,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
    ...shadows.soft,
  },
  main: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.sm,
  },
  name: {
    ...typography.bodyBold,
    color: colors.ink,
    lineHeight: lineHeight.base,
  },
  serving: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primaryDark,
    marginTop: spacing.xxs,
  },
  subtitle: {
    fontSize: fontSize.xs,
    fontWeight: '400',
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  badgeTrack: {
    width: 28,
    height: 5,
    borderRadius: radius.bar,
    backgroundColor: colors.onTintTrack,
    overflow: 'hidden',
  },
  badgeFill: {
    height: 5,
    borderRadius: radius.bar,
  },
  badgeText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  kcal: {
    fontSize: fontSize.h3,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'right',
    marginRight: spacing.sm,
  },
  kcalUnit: {
    fontSize: fontSize.xs,
    fontWeight: '400',
    color: colors.inkMuted,
  },
  addBtn: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.pill,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnPressed: {
    backgroundColor: colors.primarySoft,
    opacity: 0.85,
  },
});
