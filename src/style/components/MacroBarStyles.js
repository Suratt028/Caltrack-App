import { StyleSheet } from 'react-native';
import { colors, radius, spacing, fontSize } from '../../theme/colors';

export default StyleSheet.create({
  // Spacing between bars comes from the parent's gap.
  row: {},
  // Wraps the numbers under the name when three bars share a phone-width row.
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xs, justifyContent: 'space-between', alignItems: 'baseline', marginBottom: spacing.xs },
  label: { fontSize: fontSize.sm, fontWeight: '700', color: colors.ink },
  value: { fontSize: fontSize.sm, fontWeight: '600', color: colors.inkMuted },
  valueStrong: { color: colors.ink, fontWeight: '800', fontSize: fontSize.sm },
  valueOver: { color: colors.carbStrong },
  track: {
    height: 8,
    borderRadius: radius.bar,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radius.bar },
  overHint: {
    marginTop: spacing.xs,
    fontSize: fontSize.micro,
    fontWeight: '600',
    color: colors.carbStrong,
  },
});
