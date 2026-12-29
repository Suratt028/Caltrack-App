import { StyleSheet } from 'react-native';
import { colors, fontSize, lineHeight, radius, size, spacing, typography } from '../../theme/colors';

export default StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  // Takes focus for screen readers only, so it shows no ring.
  heading: { outlineWidth: 0 },
  title: {
    ...typography.h2,
    color: colors.ink,
  },
  food: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  name: {
    ...typography.bodyBold,
    lineHeight: lineHeight.base,
    color: colors.ink,
  },
  details: {
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  kcal: {
    ...typography.bodyBold,
    color: colors.ink,
    marginTop: spacing.xs,
  },
  hint: {
    ...typography.body,
    lineHeight: lineHeight.base,
    color: colors.inkMuted,
    marginVertical: spacing.md,
  },
  edit: { marginTop: spacing.sm },
  remove: { minHeight: size.controlLg, marginTop: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  removePressed: { opacity: 0.6 },
  removeText: { fontSize: fontSize.lg, fontWeight: '600', color: colors.danger },
});
