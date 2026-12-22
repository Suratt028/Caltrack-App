import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, typography } from '../../theme/colors';

export default StyleSheet.create({
  fieldLabel: {
    ...typography.label,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignSelf: 'flex-start',
  },
  button: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.inner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    backgroundColor: colors.mint,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  input: {
    width: 64,
    minHeight: size.touch,
    paddingVertical: spacing.sm,
    borderRadius: radius.inner,
    backgroundColor: colors.surfaceMuted,
    textAlign: 'center',
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.ink,
  },
  unit: {
    ...typography.body,
    color: colors.inkMuted,
    paddingHorizontal: spacing.sm,
  },
});
