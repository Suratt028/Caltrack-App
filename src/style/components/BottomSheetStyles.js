import { StyleSheet } from 'react-native';
import { colors, radius } from '../../theme/colors';

export default StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  backdropPress: { flex: 1 },
  // Full width on phones; on wide screens it sits centred with a max width.
  sheetWrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  // Taller than the bar it holds, so the drag is easy to catch.
  grabber: { height: 28, alignItems: 'center', justifyContent: 'center', cursor: 'grab', touchAction: 'none', userSelect: 'none' },
  handle: { width: 36, height: 5, borderRadius: radius.pill, backgroundColor: colors.handle },
});
