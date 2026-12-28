import React from 'react';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { colors } from '../theme/colors';
import { AI_MIN_AGE } from '../utils/aiAge';
import styles from '../style/components/AdultConfirmStyles';

/** The tick a guest gives before a trial scan: there is no account to read an age from. */
export default function AdultConfirm({ value, onChange }) {
  const label = `ฉันอายุ ${AI_MIN_AGE} ปีขึ้นไป`;
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      aria-checked={value}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Ionicons name={value ? 'checkbox' : 'square-outline'} size={24} color={value ? colors.primary : colors.inkMuted} />
      <Text style={styles.label}>{label} <Text style={styles.note}>(จำเป็นสำหรับการสแกนด้วย AI)</Text></Text>
    </Pressable>
  );
}
