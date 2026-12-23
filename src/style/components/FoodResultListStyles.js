import { StyleSheet } from 'react-native';
import { colors, spacing, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  noMatch: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.sm,
  },
  heading: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    fontWeight: '600',
    color: colors.inkMuted,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
});
