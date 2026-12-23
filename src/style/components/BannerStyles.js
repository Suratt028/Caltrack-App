import { StyleSheet } from 'react-native';
import { radius, spacing, size, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  icon: {
    marginRight: spacing.sm,
  },
  message: {
    flex: 1,
    fontSize: fontSize.sm,
    fontWeight: '600',
    lineHeight: lineHeight.sm,
  },
  action: {
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  actionPressed: {
    opacity: 0.6,
  },
  actionText: {
    fontSize: fontSize.md,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
