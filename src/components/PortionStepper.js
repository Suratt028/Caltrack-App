import React, { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from './AppText';
import { TextInput } from './AppTextInput';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import styles from '../style/components/PortionStepperStyles';

/**
 * Portion amount stepper: −/+ adjust by `step`, the number can also be typed.
 * Matches the web PortionStepper (design §6.9).
 */
export default function PortionStepper({
  amount,
  onChange,
  step = 0.5,
  min = 0.5,
  max = 20,
  label = 'จำนวน',
  unit,
  inputValue,
  onInputChange,
  disabled = false,
}) {
  const [draft, setDraft] = useState(String(amount));

  useEffect(() => {
    setDraft(String(amount));
  }, [amount]);

  const controlled = onInputChange != null;
  const clamp = (value) => Math.min(max, Math.max(min, value));

  const parse = (raw) => (String(raw).trim() === '' ? NaN : Number(String(raw).replace(',', '.')));

  // Apply valid numbers while typing: tapping Save on a phone doesn't blur the
  // field first, so waiting for blur would save the previous amount.
  const type = (raw) => {
    setDraft(raw);
    const parsed = parse(raw);
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) onChange(parsed);
  };

  const commit = (raw) => {
    const parsed = parse(raw);
    const next = Number.isFinite(parsed) ? clamp(parsed) : amount;
    onChange(next);
    setDraft(String(next));
  };

  const stepBy = (delta) => {
    // Avoid floating point dust like 1.2000000000000002
    onChange(clamp(Math.round((amount + delta) * 100) / 100));
  };

  return (
    <View>
      {!!label && <Text style={styles.fieldLabel}>{label}</Text>}
      <View style={styles.stepper}>
        <Pressable
          onPress={() => stepBy(-step)}
          disabled={(disabled || amount == null || amount <= min)}
          accessibilityRole="button"
          accessibilityLabel="ลดจำนวน"
          accessibilityState={{ disabled: (disabled || amount == null || amount <= min) }}
          hitSlop={6}
          style={({ pressed }) => [styles.button, (disabled || amount == null || amount <= min) && styles.buttonDisabled, pressed && styles.buttonPressed]}
        >
          <Ionicons name="remove" size={22} color={colors.primary} />
        </Pressable>

        <TextInput
          editable={!disabled}
          value={controlled ? inputValue : draft}
          onChangeText={onInputChange ?? type}
          onBlur={controlled ? undefined : () => commit(draft)}
          onSubmitEditing={controlled ? undefined : () => commit(draft)}
          keyboardType="decimal-pad"
          returnKeyType="done"
          selectTextOnFocus
          accessibilityLabel="จำนวน"
          style={styles.input}
        />

        <Pressable
          onPress={() => stepBy(step)}
          disabled={(disabled || amount == null || amount >= max)}
          accessibilityRole="button"
          accessibilityLabel="เพิ่มจำนวน"
          accessibilityState={{ disabled: (disabled || amount == null || amount >= max) }}
          hitSlop={6}
          style={({ pressed }) => [styles.button, (disabled || amount == null || amount >= max) && styles.buttonDisabled, pressed && styles.buttonPressed]}
        >
          <Ionicons name="add" size={22} color={colors.primary} />
        </Pressable>

        {!!unit && <Text style={styles.unit}>{unit}</Text>}
      </View>
    </View>
  );
}
