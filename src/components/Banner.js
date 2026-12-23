import React, { useEffect, useRef } from 'react';
import { Animated, Pressable } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { animateTo, springs } from '../theme/motion';
import { hapticError, hapticSuccess } from '../utils/haptics';
import styles from '../style/components/BannerStyles';

const TONES = {
  success: { icon: 'checkmark-circle', color: colors.success, bg: colors.successSoft, border: colors.border },
  error: { icon: 'alert-circle', color: colors.danger, bg: colors.dangerSoft, border: colors.border },
  warning: { icon: 'information-circle', color: colors.carbStrong, bg: colors.warnBg, border: colors.border },
  info: { icon: 'information-circle', color: colors.primaryDark, bg: colors.mint, border: colors.border },
};

/**
 * Inline feedback banner for loading / success / error messages.
 * Always paired with text (never colour alone) and screen-reader friendly.
 * `actionTitle` + `onAction` add one text button, e.g. "เลิกทำ".
 */
export default function Banner({ tone = 'info', message, icon, actionTitle, onAction, onDismiss, style }) {
  const drop = useRef(new Animated.Value(0)).current;

  // Same feedback on every screen that reports a result.
  useEffect(() => {
    if (!message) return;
    if (tone === 'success') hapticSuccess();
    if (tone === 'error') hapticError();
  }, [message, tone]);

  // Drops in from above each time there is something new to say.
  useEffect(() => {
    if (!message) return;
    drop.setValue(0);
    animateTo(drop, 1, springs.snappy);
  }, [message, drop]);

  if (!message) return null;
  const preset = TONES[tone] || TONES.info;

  return (
    <Animated.View
      style={[
        styles.wrap,
        { backgroundColor: preset.bg, borderColor: preset.border },
        { opacity: drop, transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] },
        style,
      ]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Ionicons name={icon || preset.icon} size={20} color={preset.color} style={styles.icon} />
      <Text style={[styles.message, { color: preset.color }]}>{message}</Text>
      {!!onAction && (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionTitle}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
        >
          <Text style={[styles.actionText, { color: preset.color }]}>{actionTitle}</Text>
        </Pressable>
      )}
      {!!onDismiss && (
        <Pressable onPress={onDismiss} hitSlop={12} accessibilityRole="button" accessibilityLabel="ปิดข้อความ">
          <Ionicons name="close" size={18} color={preset.color} />
        </Pressable>
      )}
    </Animated.View>
  );
}
