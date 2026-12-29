import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text } from './AppText';
import { MEAL_LABEL } from './MealChips';
import PrimaryButton from './PrimaryButton';
import { hapticWarning } from '../utils/haptics';
import { dayLabel } from '../utils/logDate';
import { entryServing } from '../utils/logEntry';
import styles from '../style/components/RemoveEntryCardStyles';

/**
 * Asks before a logged food is deleted: it may have been eaten, or only logged wrongly.
 * Shown inside EntryEditSheet, so closing that sheet is the same as keeping the food.
 */
export default function RemoveEntryCard({ entry, dateKey, onKeep, onEdit, onRemove }) {
  const heading = useRef(null);
  // The card can replace the edit form in an open sheet: move the reader and keyboard to it.
  useEffect(() => {
    hapticWarning();
    if (Platform.OS === 'web') heading.current?.focus();
    else if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
  }, []);

  const details = [entryServing(entry) || '1 ที่', MEAL_LABEL[entry.meal] || 'อื่น ๆ', dayLabel(dateKey)].join(' · ');
  const kcal = `${Math.round(Number(entry.kcal) || 0).toLocaleString('th-TH')} kcal`;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View ref={heading} tabIndex={-1} accessible accessibilityRole="header" style={styles.heading}>
        <Text style={styles.title}>ลบรายการนี้ไหม?</Text>
      </View>
      <View style={styles.food} accessible accessibilityLabel={`${entry.name} ${details} ${kcal}`}>
        <Text style={styles.name}>{entry.name}</Text>
        <Text style={styles.details}>{details}</Text>
        <Text style={styles.kcal}>{kcal}</Text>
      </View>
      <Text style={styles.hint}>ถ้ากินไปแล้ว เก็บไว้ ยอดของวันจะได้ตรงกับที่กินจริง</Text>
      <PrimaryButton title="กินไปแล้ว เก็บไว้" icon="checkmark" onPress={onKeep} />
      <PrimaryButton title="บันทึกผิด แก้ไข" icon="create-outline" variant="outline" onPress={onEdit} style={styles.edit} />
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        style={({ pressed }) => [styles.remove, pressed && styles.removePressed]}
      >
        <Text style={styles.removeText}>ไม่ได้กิน ลบออก</Text>
      </Pressable>
    </ScrollView>
  );
}
