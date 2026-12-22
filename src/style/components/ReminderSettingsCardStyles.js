import { StyleSheet } from 'react-native';
import { colors, radius, spacing, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...typography.h3,
    fontSize: fontSize.base,
    color: colors.ink,
  },
  subtitle: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  denied: {
    marginTop: spacing.sm,
    fontSize: fontSize.sm,
    color: colors.turmericDark,
    textDecorationLine: 'underline',
  },
});
