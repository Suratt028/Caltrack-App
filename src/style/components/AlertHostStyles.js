import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

export default StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  alert: { width: '100%', maxWidth: 300, borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden', ...shadows.popover },
  text: { padding: spacing.ml, gap: spacing.xs },
  title: { ...typography.h3, lineHeight: lineHeight.h3, color: colors.ink, textAlign: 'center' },
  message: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, color: colors.inkMuted, textAlign: 'center' },
  buttons: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  button: { flex: 1, minHeight: size.control, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  pressed: { backgroundColor: colors.surfaceMuted },
  cancelText: { fontSize: fontSize.lg, color: colors.primary },
  confirmText: { fontSize: fontSize.lg, fontWeight: '600', color: colors.primary, textAlign: 'center' },
  destructiveText: { color: colors.danger },
});
