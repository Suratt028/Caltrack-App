import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from './AppText';
import { TextInput } from './AppTextInput';
import Banner from './Banner';
import BottomSheet from './BottomSheet';
import { MEAL_SEGMENTS } from './MealChips';
import PortionStepper from './PortionStepper';
import PrimaryButton from './PrimaryButton';
import RemoveEntryCard from './RemoveEntryCard';
import SegmentedControl from './SegmentedControl';
import { colors } from '../theme/colors';
import { amountPatch, entryAmount, isTypedEntry } from '../utils/entryEdit';
import { parseLogKcal } from '../utils/logScreenActions';
import styles from '../style/components/EntryEditSheetStyles';

const MAX_KCAL = 10000;
const formatNumber = (value) => (Math.round((Number(value) || 0) * 10) / 10).toLocaleString('th-TH');

/**
 * Edits a logged entry: its meal and amount, or the name and kcal of a food the
 * user typed in. `onSave(patch)` gets only what changed and may throw.
 * `editing`: { entry, dateKey, removing } or null. While `removing`, the sheet asks before
 * deleting instead; one sheet for both, as iOS can't open a second one on top of it.
 */
export default function EntryEditSheet({ editing, onClose, onSave, onAskRemove, onEdit, onRemove }) {
  // Keeps the last entry on screen while the sheet slides away.
  const [last, setLast] = useState(editing);
  useEffect(() => {
    if (editing) setLast(editing);
  }, [editing]);
  const { entry, dateKey, removing } = editing || last || {};

  return (
    <BottomSheet visible={!!editing} onClose={onClose}>
      {removing ? <RemoveEntryCard entry={entry} dateKey={dateKey} onKeep={onClose} onEdit={onEdit} onRemove={onRemove} /> : null}
      {/* Stays mounted behind the question, so what was typed is still there after it. */}
      {entry ? <EntryForm key={entry.id} entry={entry} hidden={!!removing} onClose={onClose} onSave={onSave} onRemove={onAskRemove} /> : null}
    </BottomSheet>
  );
}

function EntryForm({ entry, hidden, onClose, onSave, onRemove }) {
  const control = entryAmount(entry);
  const typed = isTypedEntry(entry);
  const [meal, setMeal] = useState(entry.meal);
  const [amount, setAmount] = useState(control.amount);
  const [name, setName] = useState(entry.name || '');
  const [kcalText, setKcalText] = useState(String(Number(entry.kcal) || 0));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const kcal = parseLogKcal(kcalText);
  const patch = {
    ...(meal !== entry.meal && { meal }),
    ...(typed
      ? {
        ...(name.trim() !== entry.name && { name: name.trim() }),
        ...(kcal !== Number(entry.kcal) && { kcal }),
      }
      : amountPatch(entry, amount)),
  };
  const changed = Object.keys(patch).length > 0;
  const next = { ...entry, ...patch };

  const save = async () => {
    if (saving) return;
    if (typed && !name.trim()) {
      setError('กรอกชื่ออาหาร');
      return;
    }
    if (typed && !(kcal >= 0 && kcal <= MAX_KCAL)) {
      setError(`กรอกพลังงานเป็นตัวเลข 0–${MAX_KCAL.toLocaleString('th-TH')} kcal`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(patch);
    } catch (saveError) {
      setError(saveError?.message || 'แก้ไขไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      setSaving(false);
    }
  };

  return (
    <ScrollView style={hidden && styles.hidden} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={styles.title} accessibilityRole="header">แก้ไขรายการ</Text>
      {typed ? null : <Text style={styles.name} numberOfLines={2}>{entry.name}</Text>}

      <Text style={styles.label}>มื้ออาหาร</Text>
      <SegmentedControl options={MEAL_SEGMENTS} value={meal} onChange={setMeal} label="มื้ออาหาร" />

      {typed ? (
        <>
          <Text style={styles.label}>ชื่ออาหาร</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            maxLength={200}
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="ชื่ออาหาร"
          />
          <Text style={styles.label}>พลังงาน (kcal)</Text>
          <TextInput
            style={styles.input}
            value={kcalText}
            onChangeText={setKcalText}
            keyboardType="decimal-pad"
            accessibilityLabel="พลังงาน (kcal)"
          />
        </>
      ) : (
        <>
          <View style={styles.amount}>
            <PortionStepper
              amount={amount}
              onChange={setAmount}
              step={control.step}
              min={control.min}
              max={control.max}
              unit={control.unit}
            />
          </View>
          <View style={styles.total} accessibilityLiveRegion="polite">
            <Text style={styles.totalKcal}>{formatNumber(Math.round(next.kcal))} kcal</Text>
            <Text style={styles.totalMacros}>
              {`โปรตีน ${formatNumber(next.protein)} · คาร์บ ${formatNumber(next.carbs)} · ไขมัน ${formatNumber(next.fat)} กรัม`}
            </Text>
          </View>
        </>
      )}

      {error ? <Banner tone="error" message={error} onDismiss={() => setError('')} style={styles.error} /> : null}

      <View style={styles.actions}>
        <PrimaryButton title="ยกเลิก" variant="outline" onPress={onClose} disabled={saving} style={styles.action} />
        <PrimaryButton
          title="บันทึกการแก้ไข"
          icon="checkmark"
          onPress={save}
          loading={saving}
          disabled={!changed}
          style={styles.action}
        />
      </View>
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          disabled={saving}
          accessibilityRole="button"
          style={({ pressed }) => [styles.remove, pressed && styles.removePressed]}
        >
          <Text style={styles.removeText}>ลบรายการ</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
