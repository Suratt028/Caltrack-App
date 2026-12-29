import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography } from '../../theme/colors';

export default StyleSheet.create({
  card: {
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    // The info button is taller than the title; pull the row in to match the other cards.
    marginTop: -spacing.sm,
    marginBottom: spacing.xs,
  },
  headerIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  title: {
    ...typography.h3,
    flex: 1,
    color: colors.ink,
  },
  infoButton: {
    width: size.touch,
    height: size.touch,
    marginRight: -spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    gap: spacing.sm,
    marginBottom: spacing.ms,
  },
  infoText: {
    color: colors.inkMuted,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    paddingRight: spacing.sm,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 62,
    borderRadius: radius.sm, // so the web focus ring follows the box
    color: colors.ink,
    fontSize: fontSize.base,
    lineHeight: lineHeight.base,
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.sm,
    textAlignVertical: 'center',
  },
  clear: {
    width: 36,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  send: {
    width: size.touch,
    height: size.touch,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    backgroundColor: colors.handle,
  },
  consent: {
    marginTop: spacing.ms,
  },
  note: {
    marginTop: spacing.sm,
  },
  methods: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.ms,
  },
  method: {
    flex: 1,
    minWidth: 0,
    minHeight: size.controlLg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  methodActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  methodText: {
    color: colors.ink,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.75,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  rowButton: {
    flex: 1,
  },
});
