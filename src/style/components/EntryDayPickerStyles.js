import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, typography } from '../../theme/colors';

export default StyleSheet.create({
  label: {
    ...typography.label,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowPast: {
    borderColor: colors.turmeric,
    backgroundColor: colors.warnBg,
  },
  arrow: {
    width: size.control,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: {
    flex: 1,
    textAlign: 'center',
    color: colors.ink,
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  dayPast: {
    color: colors.turmericDark,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  choice: {
    minHeight: size.touch,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceText: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.inkMuted,
  },
  pressed: {
    opacity: 0.75,
  },
});
