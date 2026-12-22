import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, contentWidth } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  backBtn: {
    borderRadius: radius.pill,
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  title: {
    fontSize: fontSize.h3,
    fontWeight: '700',
    color: colors.ink,
  },
  content: {
    width: '100%',
    maxWidth: contentWidth.form,
    alignSelf: 'center',
    padding: spacing.ml,
    paddingBottom: spacing.xxl,
  },
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: spacing.md,
  },
  label: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.inkMuted,
    marginBottom: spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    padding: spacing.md,
    fontSize: fontSize.md,
    backgroundColor: colors.surface,
    color: colors.ink,
  },
  textArea: {
    minHeight: 100,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
  },
  emptyText: {
    color: colors.inkFaint,
    fontSize: fontSize.sm,
    fontStyle: 'italic',
    paddingVertical: spacing.sm,
  },
  ticketCard: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: spacing.md,
  },
  ticketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  ticketId: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.inkFaint,
  },
  ticketTopic: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.ink,
  },
  ticketDetail: {
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginTop: spacing.xxs,
  },
  ticketDate: {
    fontSize: fontSize.micro,
    color: colors.inkFaint,
    marginTop: spacing.sm,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  badgeText: {
    fontSize: fontSize.micro,
    fontWeight: '600',
  },
});
