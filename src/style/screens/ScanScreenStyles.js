import { StyleSheet } from 'react-native';
import { colors, radius, spacing, size, fontSize, lineHeight, typography, shadows } from '../../theme/colors';

export default StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.ml,
    paddingTop: spacing.ml,
    paddingBottom: spacing.xxl,
  },
  scanHero: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    ...shadows.card,
    padding: spacing.ml,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  scanHeroIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  scanHeroTitle: {
    color: colors.ink,
    fontWeight: '800',
    fontSize: fontSize.h3,
  },
  scanHeroText: {
    color: colors.inkMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
    lineHeight: lineHeight.sm,
    fontSize: fontSize.sm,
  },
  stepsRow: {
    width: '100%',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  stepText: {
    flex: 1,
    color: colors.inkMuted,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    width: '100%',
  },
  consentText: {
    color: colors.inkMuted,
    flex: 1,
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
    marginLeft: spacing.xs,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  successState: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  successIcon: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  successTitle: {
    ...typography.h1,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  successText: {
    color: colors.inkMuted,
    fontSize: fontSize.base,
    textAlign: 'center',
    lineHeight: lineHeight.base,
    marginBottom: spacing.lg,
  },
  successActions: {
    flexDirection: 'row',
    width: '100%',
  },
  actionsRow: {
    flexDirection: 'row',
    marginTop: 0,
  },
  imageCard: {
    padding: 0,
    overflow: 'hidden',
    marginTop: spacing.md,
  },
  analyzingBox: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  analyzingText: {
    marginTop: spacing.md,
    color: colors.ink,
    fontWeight: '700',
    fontSize: fontSize.base,
  },
  analyzingHint: {
    marginTop: spacing.xs,
    color: colors.inkMuted,
    fontSize: fontSize.xs,
    textAlign: 'center',
  },
  demoTag: {
    alignSelf: 'flex-start',
    backgroundColor: colors.turmericSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  demoTagText: {
    fontSize: fontSize.micro,
    fontWeight: '700',
    color: colors.turmericDark,
  },
  mealSection: {
    marginBottom: spacing.md,
  },
  actionGap: {
    marginRight: spacing.sm,
  },
});
