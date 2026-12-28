import { StyleSheet } from 'react-native';
import { colors, fontSize, lineHeight, radius, spacing } from '../../theme/colors';

const note = { fontSize: fontSize.xs, lineHeight: lineHeight.xs, color: colors.inkMuted };

export default StyleSheet.create({
  card: { alignSelf: 'stretch', gap: spacing.ms, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: fontSize.h3, lineHeight: lineHeight.h3, fontWeight: '700', color: colors.ink },
  note,
  figure: { fontSize: fontSize.figure, lineHeight: lineHeight.figure, fontWeight: '700', color: colors.ink },
  unit: { fontSize: fontSize.md, fontWeight: '600', color: colors.inkMuted },
  text: { fontSize: fontSize.base, lineHeight: lineHeight.base, color: colors.ink },
  over: { color: colors.carbStrong, fontWeight: '700' },
  left: { color: colors.primary, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  grow: { flex: 1 },
  strong: { fontWeight: '700' },
  section: { gap: spacing.xs, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.ms },
  rings: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  bars: { flexGrow: 1, flexBasis: 150, gap: spacing.ms },
  facts: { ...note, marginTop: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: colors.border },
  warning: { borderRadius: radius.inner, backgroundColor: colors.warnBg, padding: spacing.ms, color: colors.carbStrong },
});
