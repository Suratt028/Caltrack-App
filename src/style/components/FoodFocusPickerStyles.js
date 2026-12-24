import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, typography } from '../../theme/colors';

export default StyleSheet.create({
  title: { ...typography.label, color: colors.inkMuted, marginBottom: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  card: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    minHeight: size.touch,
    borderRadius: radius.sm,
    borderWidth: 1.5,
  },
  cardPressed: { opacity: 0.8 },
  cardTitle: typography.label,
});
