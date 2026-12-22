import { StyleSheet } from 'react-native';
import { colors, spacing, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  wrap: {
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  titleWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  right: {
    marginLeft: spacing.sm,
  },
  title: {
    ...typography.display,
    color: colors.ink,
  },
  subtitle: {
    ...typography.body,
    color: colors.inkMuted,
    marginTop: spacing.xs,
    lineHeight: lineHeight.base,
  },
});
