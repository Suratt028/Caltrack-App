import { StyleSheet } from 'react-native';
import { colors, spacing, fontSize } from '../../theme/colors';

export const ACTION_WIDTH = 84;

export default StyleSheet.create({
  clip: { overflow: 'hidden' },
  actions: { ...StyleSheet.absoluteFill, flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: colors.danger },
  action: { width: ACTION_WIDTH, alignItems: 'center', justifyContent: 'center', gap: spacing.xxs },
  actionPressed: { opacity: 0.7 },
  actionText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.white },
  row: { backgroundColor: colors.surface, userSelect: 'none', touchAction: 'pan-y' },
  // Covers an open row, so the next tap closes it instead of opening the entry.
  closer: { ...StyleSheet.absoluteFill },
});
