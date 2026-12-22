import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, typography } from '../../theme/colors';

export default StyleSheet.create({
  fieldLabel: {
    ...typography.label,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minHeight: size.touch,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipPressed: {
    opacity: 0.85,
  },
  chipText: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.inkMuted,
  },
  chipTextActive: {
    color: colors.primaryDark,
  },
});
