import { StyleSheet } from 'react-native';
import { colors, spacing, fontSize, lineHeight } from '../../theme/colors';

export default StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: {
    // absoluteFillObject is gone in RN 0.86 (spreading it was a no-op); absoluteFill is the plain object.
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    color: colors.ink,
    // Noto Sans Thai's ascent is tall: at the 42px stat size a tighter line box
    // clips the top of the digits on iOS.
    lineHeight: lineHeight.stat,
  },
  smallValue: { fontSize: fontSize.display, lineHeight: lineHeight.display },
  unit: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.inkMuted,
  },
  unitOver: {
    color: colors.carbStrong,
  },
  caption: {
    marginTop: spacing.sm,
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.inkMuted,
  },
  captionOver: {
    color: colors.carbStrong,
  },
});
