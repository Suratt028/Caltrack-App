import { StyleSheet } from 'react-native';
import { colors, fontSize, lineHeight, radius, size, spacing } from '../../theme/colors';

const row = { flexDirection: 'row', alignItems: 'center', gap: spacing.sm };

export default StyleSheet.create({
  card: { alignSelf: 'stretch', gap: spacing.ms, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: fontSize.h3, lineHeight: lineHeight.h3, fontWeight: '700', color: colors.ink },
  row,
  grow: { flex: 1 },
  strong: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: '700', color: colors.ink },
  text: { fontSize: fontSize.base, lineHeight: lineHeight.base, color: colors.ink },
  note: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, color: colors.inkMuted },
  link: { fontSize: fontSize.md, fontWeight: '600', color: colors.primary },
  figure: { fontSize: fontSize.figure, lineHeight: lineHeight.figure, fontWeight: '700', color: colors.ink },
  unit: { fontSize: fontSize.md, fontWeight: '600', color: colors.inkMuted },
  error: { fontSize: fontSize.md, lineHeight: lineHeight.md, color: colors.danger },
  section: { gap: spacing.sm },
  option: {
    ...row, minHeight: size.control, paddingHorizontal: spacing.ms, paddingVertical: spacing.sm,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.inner,
  },
  selected: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.6 },
  search: { ...row, borderRadius: radius.input, backgroundColor: colors.surfaceMuted, paddingRight: spacing.xs },
  input: { flex: 1, minWidth: 0, height: size.touch, paddingHorizontal: spacing.ms, borderRadius: radius.input, fontSize: fontSize.lg, color: colors.ink },
  touch: { minWidth: size.touch, minHeight: size.touch, alignItems: 'center', justifyContent: 'center' },
  dayRow: { ...row, minHeight: size.touch, paddingRight: spacing.sm },
});
