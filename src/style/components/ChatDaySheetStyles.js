import { StyleSheet } from 'react-native';
import { colors, fontSize, lineHeight, radius, size, spacing } from '../../theme/colors';

export default StyleSheet.create({
  list: { flexGrow: 0, maxHeight: 440 },
  content: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  title: { fontSize: fontSize.h2, lineHeight: lineHeight.h2, fontWeight: '700', color: colors.ink, padding: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: size.control, paddingHorizontal: spacing.sm, borderRadius: radius.inner },
  selected: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.7 },
  day: { flex: 1, fontSize: fontSize.base, lineHeight: lineHeight.base, fontWeight: '600', color: colors.ink },
  muted: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, fontWeight: '400', color: colors.inkMuted },
});
