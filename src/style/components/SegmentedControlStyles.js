import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, shadows } from '../../theme/colors';

export default StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.button,
    backgroundColor: colors.mint,
  },
  // Grey track, for a control inside a white card.
  trackMuted: { backgroundColor: colors.surfaceMuted },
  segment: {
    flex: 1,
    minHeight: size.touch,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.inner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSm: {
    minHeight: size.touch,
  },
  thumb: {
    position: 'absolute',
    top: spacing.xs,
    bottom: spacing.xs,
    left: spacing.xs,
    borderRadius: radius.inner,
    backgroundColor: colors.thumb,
    ...shadows.thumb,
  },
  segmentPressed: {
    opacity: 0.75,
  },
  segmentText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  segmentTextSm: {
    fontSize: fontSize.sm,
  },
  segmentTextSelected: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
});
