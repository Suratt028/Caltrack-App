import { StyleSheet } from 'react-native';
import { colors, spacing, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  text: {
    color: colors.inkMuted,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    marginBottom: spacing.md,
  },
  section: {
    marginBottom: spacing.md,
  },
});
