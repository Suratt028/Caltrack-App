import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { colors } from '../theme/colors';
import { todayKey } from '../utils/calculations';
import { dayKeyDate, dayLabel, nextDayKey, previousDayKey } from '../utils/logDate';
import { thaiDate, thaiDateLong } from '../utils/thaiDate';
import styles from '../style/components/EntryDayPickerStyles';

function Arrow({ icon, label, disabled, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={disabled ? colors.handle : colors.primary} />
    </Pressable>
  );
}

/**
 * Which day the entry goes to, one step at a time. `value` is a "YYYY-MM-DD" key, or null
 * when the user still has to choose. Any day but today stands out.
 */
export default function EntryDayPicker({ value, onChange }) {
  const today = todayKey();
  if (!value) {
    return (
      <View>
        <Text style={styles.label}>วันที่บันทึก</Text>
        <View style={styles.choices}>
          {[today, previousDayKey(today), previousDayKey(previousDayKey(today))].map((key) => (
            <Pressable
              key={key}
              onPress={() => onChange(key)}
              accessibilityRole="button"
              accessibilityLabel={`บันทึกลง${thaiDateLong(dayKeyDate(key))}`}
              style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
            >
              <Text style={styles.choiceText}>{dayLabel(key, today)}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }
  const isToday = value >= today;
  const date = dayKeyDate(value);
  const label = dayLabel(value, today);
  return (
    <View>
      <Text style={styles.label}>วันที่บันทึก</Text>
      <View style={[styles.row, !isToday && styles.rowPast]}>
        <Arrow icon="chevron-back" label="เลือกวันก่อนหน้า" onPress={() => onChange(previousDayKey(value))} />
        <Text
          style={[styles.day, !isToday && styles.dayPast]}
          accessibilityLabel={`บันทึกลง${thaiDateLong(date)}`}
          accessibilityLiveRegion="polite"
        >
          {/* An older day's label is its date already. */}
          {value === today || value === previousDayKey(today) ? `${label} · ` : ''}{thaiDate(date)}
        </Text>
        <Arrow icon="chevron-forward" label="เลือกวันถัดไป" disabled={isToday} onPress={() => onChange(nextDayKey(value))} />
      </View>
    </View>
  );
}
