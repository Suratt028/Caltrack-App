import { StyleSheet } from 'react-native';
import { colors, spacing, size, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    minHeight: size.touch,
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  pressed: {
    opacity: 0.75,
  },
  label: {
    flex: 1,
    color: colors.ink,
    fontSize: fontSize.md,
    lineHeight: lineHeight.md,
    fontWeight: '600',
  },
  note: {
    color: colors.inkMuted,
    fontWeight: '400',
  },
});
