import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import PressableScale from './PressableScale';
import { colors } from '../theme/colors';
import styles from '../style/components/FoodFocusPickerStyles';

// Wording is about what the food gives you, never about "good" or "bad" food.
export const FOOD_FOCUS = [
  {
    key: 'protein',
    title: 'โปรตีนเด่น',
    tagline: 'อิ่มนาน ดูแลกล้ามเนื้อ',
    listTitle: 'เมนูโปรตีนเด่น',
    badge: 'โปรตีน',
    icon: 'barbell-outline',
    color: colors.protein,
    ink: colors.skyDark,
    soft: colors.skySoft,
  },
  {
    key: 'carbs',
    title: 'คาร์บพลังดี',
    tagline: 'พลังงานพร้อมใช้ระหว่างวัน',
    listTitle: 'เมนูคาร์บพลังดี',
    badge: 'คาร์บ',
    icon: 'flash-outline',
    color: colors.carbs,
    ink: colors.carbStrong,
    soft: colors.turmericSoft,
  },
  {
    key: 'fat',
    title: 'ไขมันเข้มข้น',
    tagline: 'พลังงานแน่น ทานพอดีก็อิ่ม',
    listTitle: 'เมนูไขมันเข้มข้น',
    badge: 'ไขมัน',
    icon: 'water-outline',
    color: colors.fat,
    ink: colors.chiliDark,
    soft: colors.chiliSoft,
  },
];

export const focusByKey = (key) => FOOD_FOCUS.find((item) => item.key === key) || null;

/**
 * Three cards for picking the style of this meal (protein / carbs / fat).
 * Tapping the selected card again clears it.
 */
export default function FoodFocusPicker({ value, onChange }) {
  return (
    <View>
      <Text style={styles.title}>เลือกตามสารอาหาร</Text>
      <View style={styles.row}>
        {FOOD_FOCUS.map((item) => {
          const active = value === item.key;
          return (
            <PressableScale
              key={item.key}
              onPress={() => onChange(active ? null : item.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.badge}
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: item.soft, borderColor: active ? item.ink : 'transparent' },
                pressed && styles.cardPressed,
              ]}
            >
              <Ionicons name={active ? 'checkmark-circle' : item.icon} size={18} color={item.ink} />
              <Text style={[styles.cardTitle, { color: item.ink }]}>{item.badge}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}
