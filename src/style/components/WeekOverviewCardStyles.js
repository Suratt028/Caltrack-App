import { StyleSheet } from 'react-native';
import { colors, spacing, fontSize, typography } from '../../theme/colors';

export default StyleSheet.create({
  title: { ...typography.h3, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.ms, marginTop: spacing.sm },
  stat: { flexGrow: 1, flexBasis: 90, minWidth: 0 },
  label: { fontSize: fontSize.xs, color: colors.inkMuted },
  value: { ...typography.h2, color: colors.ink, fontVariant: ['tabular-nums'] },
  unit: { fontSize: fontSize.xs, fontWeight: '500', color: colors.inkMuted },
  note: { fontSize: fontSize.xs, color: colors.inkMuted },
  footnote: { fontSize: fontSize.xs, color: colors.inkMuted, marginTop: spacing.sm },
});
