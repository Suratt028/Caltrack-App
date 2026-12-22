import { StyleSheet } from 'react-native';
import { colors, spacing, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  card: {
    padding: spacing.md,
  },
  inner: {
    width: '100%',
  },
  title: {
    ...typography.caption,
    color: colors.inkMuted,
  },
  value: {
    ...typography.h2,
    color: colors.ink,
    marginTop: spacing.xs,
    fontVariant: ['tabular-nums'],
  },
  body: {
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
});
