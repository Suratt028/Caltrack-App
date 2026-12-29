import { Platform, StyleSheet } from 'react-native';
import { colors, fontSize, lineHeight, radius, size, spacing } from '../../theme/colors';

const row = { flexDirection: 'row', alignItems: 'center' };

export default StyleSheet.create({
  column: { width: 280, borderRightWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  overlay: {
    flex: 1, flexDirection: 'row', backgroundColor: colors.overlay,
    // Opens outside #root, which keeps the rest of the page clear of a sideways iPhone's notch.
    ...(Platform.OS === 'web' && { paddingLeft: 'env(safe-area-inset-left)' }),
  },
  drawer: { width: '84%', maxWidth: 340, backgroundColor: colors.surface },
  backdrop: { flex: 1 },
  panel: { flex: 1, padding: spacing.ms, gap: spacing.sm },
  title: { fontSize: fontSize.h2, lineHeight: lineHeight.h2, fontWeight: '700', color: colors.ink, paddingHorizontal: spacing.xs },
  new: {
    ...row, justifyContent: 'center', gap: spacing.sm, minHeight: size.touch,
    borderRadius: radius.button, backgroundColor: colors.primarySoft,
  },
  link: { fontSize: fontSize.base, fontWeight: '600', color: colors.primary },
  list: { flex: 1 },
  row: { ...row, borderRadius: radius.inner },
  active: { backgroundColor: colors.primarySoft },
  open: { flex: 1, minHeight: size.controlLg, justifyContent: 'center', paddingHorizontal: spacing.sm },
  name: { fontSize: fontSize.base, lineHeight: lineHeight.base, fontWeight: '600', color: colors.ink },
  date: { fontSize: fontSize.xs, lineHeight: lineHeight.xs, color: colors.inkMuted },
  remove: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  removeAll: { minHeight: size.touch, alignItems: 'center', justifyContent: 'center' },
  danger: { fontSize: fontSize.md, fontWeight: '600', color: colors.danger },
  note: { fontSize: fontSize.xs, lineHeight: lineHeight.xs, color: colors.inkMuted, padding: spacing.xs },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.45 },
});
