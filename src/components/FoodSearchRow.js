import React from 'react';
import { View } from 'react-native';
import PressableScale from './PressableScale';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import styles from '../style/components/FoodSearchRowStyles';

/**
 * Search result row for the "บันทึกอาหาร" flow (mirrors the web Log search row):
 * name + what one unit is ("1 ผล ≈ 118 กรัม") on the left, kcal on the right, and a mint 44dp round
 * "+" button that opens the portion screen before saving.
 */
export default function FoodSearchRow({ name, serving, subtitle, kcal, kcalEstimated = false, onPress, badge = null }) {
  // Missing energy shows "—", not 0; calculated (not measured) energy gets "≈".
  const hasKcal = kcal != null && Number.isFinite(Number(kcal));
  const calories = hasKcal ? `${kcalEstimated ? '≈' : ''}${Math.round(Number(kcal))}` : '—';

  return (
    <View style={styles.row}>
      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        {!!serving && (
          <Text style={styles.serving} numberOfLines={1}>
            {serving}
          </Text>
        )}
        {!!subtitle && (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
        {/* Macro-focus badge: share of energy from the chosen macro, with a mini bar. */}
        {badge && (
          <View style={[styles.badge, { backgroundColor: badge.soft }]}>
            <View style={styles.badgeTrack}>
              <View style={[styles.badgeFill, { width: `${Math.round(badge.share * 100)}%`, backgroundColor: badge.color }]} />
            </View>
            <Text style={[styles.badgeText, { color: badge.ink }]}>
              {`${badge.label} ${Math.round(badge.share * 100)}% ของพลังงาน`}
            </Text>
          </View>
        )}
      </View>

      <Text style={styles.kcal}>
        {calories}
        <Text style={styles.kcalUnit}> kcal</Text>
      </Text>

      <PressableScale
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole="button"
        accessibilityLabel={`บันทึก ${name}${serving ? ` ${serving}` : ''} ${calories} แคลอรี่`}
        accessibilityHint="ปรับปริมาณก่อนบันทึกลงบันทึกอาหาร"
        style={({ pressed }) => [styles.addBtn, pressed && styles.addBtnPressed]}
        hitSlop={6}
      >
        <Ionicons name="add" size={22} color={colors.primary} />
      </PressableScale>
    </View>
  );
}
