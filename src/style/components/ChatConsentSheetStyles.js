import { StyleSheet } from 'react-native';
import { colors, fontSize, lineHeight, spacing } from '../../theme/colors';

export default StyleSheet.create({
  content: { paddingHorizontal: spacing.ml, paddingBottom: spacing.xl, gap: spacing.ms },
  title: { fontSize: fontSize.h2, lineHeight: lineHeight.h2, fontWeight: '700', color: colors.ink },
  text: { flexShrink: 1, fontSize: fontSize.base, lineHeight: lineHeight.base, color: colors.ink },
  point: { flexDirection: 'row', gap: spacing.ms },
  error: { fontSize: fontSize.md, lineHeight: lineHeight.md, color: colors.danger },
  actions: { flexDirection: 'row', gap: spacing.ms, marginTop: spacing.xs },
  action: { flex: 1 },
});
