import { StyleSheet } from 'react-native';
import { spacing, fontSize, lineHeight } from '../theme/colors';

export default StyleSheet.create({
  // The default label box cuts off Thai tone marks under the icon.
  tabLabel: { fontSize: fontSize.micro, lineHeight: lineHeight.micro, fontWeight: '700', marginTop: spacing.xxs },
});
