import { StyleSheet } from 'react-native';
import { colors, fontSize, lineHeight, radius, size, spacing } from '../../theme/colors';

const row = { flexDirection: 'row', alignItems: 'center' };

export default StyleSheet.create({
  list: { alignSelf: 'stretch', gap: spacing.sm },
  row: { ...row, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  main: { flex: 1, minHeight: size.controlLg, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  text: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, color: colors.ink },
  note: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, color: colors.inkMuted },
  kcal: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, fontWeight: '600', color: colors.ink },
  add: { ...row, gap: spacing.xs, alignSelf: 'stretch', minHeight: size.controlLg, paddingHorizontal: spacing.md, borderLeftWidth: 1, borderColor: colors.border },
  link: { fontSize: fontSize.md, fontWeight: '600', color: colors.primary },
  arrow: { marginRight: spacing.md },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.45 },
});
