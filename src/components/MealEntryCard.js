import React from 'react';
import { View, Pressable } from 'react-native';
import { Text } from './AppText';
import SwipeRow from './SwipeRow';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { MEAL_LABEL } from './MealChips';
import { entryClock, entryServing } from '../utils/logEntry';
import styles from '../style/components/MealEntryCardStyles';

// One icon per meal, mirroring the web MealCard (coffee / utensils / soup /
// cookie). soup/cookie aren't in this Ionicons build, so closest matches.
const MEAL_ICON = {
  breakfast: 'cafe-outline',
  lunch: 'restaurant-outline',
  dinner: 'fast-food-outline',
  snack: 'ice-cream-outline',
};

const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString('th-TH');

/**
 * A single logged food entry for the Home screen: mint meal tile, meal label +
 * time, name, serving line, kcal on the right, and an optional remove button.
 * With `onEdit` the entry itself is a button that opens it for editing.
 * With `onRemove` the row also slides left to delete; `showRemove` adds a button for mouse users.
 */
export default function MealEntryCard({
  meal,
  mealLabel,
  name,
  time,
  servings,
  unit,
  grams,
  kcal,
  onEdit,
  onRemove,
  first = true,
  showRemove = true,
}) {
  const label = mealLabel || MEAL_LABEL[meal] || 'อาหาร';
  const iconName = MEAL_ICON[meal] || 'restaurant-outline';
  const calories = Math.round(Number(kcal) || 0);
  const timeLabel = entryClock(time);
  const servingLabel = entryServing({ servings, unit, grams });
  const accessibilityLabel = [
    label,
    timeLabel || null,
    name,
    servingLabel || null,
    `${calories} แคลอรี่`,
  ]
    .filter(Boolean)
    .join(' ');

  const row = (
    <View style={[styles.card, !first && styles.cardDivided]}>
      <Pressable
        onPress={onEdit}
        disabled={!onEdit}
        accessible
        accessibilityRole={onEdit ? 'button' : undefined}
        accessibilityLabel={accessibilityLabel}
        accessibilityActions={onRemove ? [{ name: 'delete', label: `ลบ ${name}` }] : undefined}
        onAccessibilityAction={(event) => event.nativeEvent.actionName === 'delete' && onRemove?.()}
        accessibilityHint={onEdit ? 'แก้ไขมื้อหรือปริมาณ' : undefined}
        style={({ pressed }) => [styles.entry, pressed && styles.entryPressed]}
      >
        <View style={styles.iconTile}>
          <Ionicons name={iconName} size={20} color={colors.primary} />
        </View>
        <View style={styles.main}>
          <Text style={styles.meta} numberOfLines={1}>
            {label}
            {timeLabel ? ` · ${timeLabel}` : ''}
          </Text>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          {servingLabel ? (
            <Text style={styles.subtitle} numberOfLines={1}>{servingLabel}</Text>
          ) : null}
        </View>
        <Text style={styles.kcal}>
          {formatNumber(calories)}
          <Text style={styles.kcalUnit}> kcal</Text>
        </Text>
        {onEdit ? <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} style={styles.editIcon} /> : null}
      </Pressable>
      {!!onRemove && showRemove && (
        <Pressable
          onPress={onRemove}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`ลบ ${name}`}
          accessibilityHint="ลบรายการนี้ออกจากบันทึก"
          style={({ pressed }) => [styles.removeBtn, pressed && styles.removeBtnPressed]}
        >
          <Ionicons name="close" size={18} color={colors.inkMuted} />
        </Pressable>
      )}
    </View>
  );
  if (!onRemove) return row;
  return (
    <SwipeRow actionLabel="ลบ" accessibilityLabel={`ลบ ${name}`} onAction={onRemove}>
      {row}
    </SwipeRow>
  );
}
