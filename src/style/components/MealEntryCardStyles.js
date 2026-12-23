import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize } from '../../theme/colors';

export default StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.ms,
  },
  cardDivided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  entry: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  entryPressed: {
    opacity: 0.7,
  },
  editIcon: {
    marginLeft: spacing.sm,
  },
  iconTile: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.md,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.ms,
  },
  main: {
    flex: 1,
    minWidth: 0,
  },
  meta: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  name: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.ink,
    marginTop: spacing.xxs,
  },
  subtitle: {
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  kcal: {
    fontSize: fontSize.h3,
    fontWeight: '700',
    color: colors.ink,
    marginLeft: spacing.sm,
  },
  kcalUnit: {
    fontSize: fontSize.micro,
    fontWeight: '400',
    color: colors.inkMuted,
  },
  removeBtn: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
    marginLeft: spacing.sm,
  },
  removeBtnPressed: {
    opacity: 0.7,
  },
});
