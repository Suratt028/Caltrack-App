import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.ms,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderLeftWidth: 4,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  kind: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  title: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.ink,
    marginTop: spacing.xxs,
  },
  message: {
    fontSize: fontSize.md,
    lineHeight: lineHeight.md,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  whenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  when: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.ink,
  },
  close: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -spacing.ms,
    marginRight: -spacing.ms,
  },
});
