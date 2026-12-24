import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PressableScale from './PressableScale';
import { Text } from './AppText';
import { colors } from '../theme/colors';
import { entryServing } from '../utils/logEntry';
import styles from '../style/components/RecentFoodRowStyles';

/** A food logged before: "ซ้ำ" logs the same amount again, the name opens it to change the amount. */
export default function RecentFoodRow({ entry, busy, disabled, onRepeat, onAdjust }) {
  const detail = [entryServing(entry), `${Math.round(Number(entry.kcal) || 0).toLocaleString('th-TH')} kcal`]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.row}>
      <PressableScale
        onPress={onAdjust}
        accessibilityRole="button"
        accessibilityLabel={`${entry.name} ${detail}`}
        accessibilityHint="เปลี่ยนปริมาณก่อนบันทึก"
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <Text style={styles.name} numberOfLines={1}>{entry.name}</Text>
        <Text style={styles.detail} numberOfLines={1}>{detail}</Text>
      </PressableScale>
      <PressableScale
        onPress={onRepeat}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`บันทึก ${entry.name} ซ้ำ`}
        accessibilityHint={`บันทึกทันที ${detail}`}
        accessibilityState={{ disabled, busy }}
        style={({ pressed }) => [styles.repeat, pressed && styles.pressed]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <>
            <Ionicons name="repeat" size={18} color={colors.primary} />
            <Text style={styles.repeatText}>บันทึกซ้ำ</Text>
          </>
        )}
      </PressableScale>
    </View>
  );
}
