import { StyleSheet } from 'react-native';
import { colors, spacing, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  wrap: {
    width: '100%',
  },
  canvas: {
    width: '100%',
    minHeight: 176,
    alignItems: 'flex-start',
  },
  caption: {
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    color: colors.inkMuted,
    marginTop: spacing.sm,
  },
  // Visually hidden but still announced by screen readers.
  srOnly: {
    position: 'absolute',
    left: 0,
    top: 0,
    opacity: 0,
    fontSize: fontSize.micro,
    lineHeight: lineHeight.micro,
  },
});
