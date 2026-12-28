import React, { useMemo } from 'react';
import { FlatList, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import BottomSheet from './BottomSheet';
import { sumDayTotals } from '../data/userDataTransforms';
import { colors } from '../theme/colors';
import { dayHeading, daysToChoose } from '../utils/chatDay';
import styles from '../style/components/ChatDaySheetStyles';

/** Jumps the chat to another day; every day shows what was logged on it. */
export default function ChatDaySheet({ visible, day, today, logsByDay, onChoose, onClose }) {
  const days = useMemo(() => daysToChoose(logsByDay, today), [logsByDay, today]);
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <FlatList
        data={days}
        keyExtractor={(key) => key}
        style={styles.list}
        contentContainerStyle={styles.content}
        ListHeaderComponent={<Text accessibilityRole="header" style={styles.title}>เลือกวัน</Text>}
        renderItem={({ item: key }) => {
          const { title, date } = dayHeading(key, today);
          const entries = logsByDay[key];
          return (
            <Pressable accessibilityRole="button" accessibilityState={{ selected: key === day }} onPress={() => onChoose(key)}
              style={({ pressed }) => [styles.row, key === day && styles.selected, pressed && styles.pressed]}>
              <Text style={styles.day}>{title}{!!date && <Text style={styles.muted}>{`  ${date}`}</Text>}</Text>
              <Text style={styles.muted}>
                {entries?.length ? `${Math.round(sumDayTotals(entries).kcal).toLocaleString('th-TH')} kcal` : 'ไม่มีบันทึก'}
              </Text>
              {key === day && <Ionicons name="checkmark" size={18} color={colors.primary} />}
            </Pressable>
          );
        }}
      />
    </BottomSheet>
  );
}
