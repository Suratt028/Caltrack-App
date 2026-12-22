import { StyleSheet } from 'react-native';
import { colors, radius, spacing, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  wrap: {
    width: '100%',
  },
  canvas: {
    width: '100%',
    minHeight: 176,
    alignItems: 'flex-start',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs, marginTop: spacing.sm, marginBottom: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  legendSwatch: { width: 12, height: 12, borderRadius: radius.bar },
  legendOutlined: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary },
  legendLine: { width: 16, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink },
  legendText: { fontSize: fontSize.xs, color: colors.inkMuted },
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
