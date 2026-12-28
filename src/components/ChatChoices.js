import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { matchDishes } from '../services/chatFoodService';
import { colors } from '../theme/colors';
import { usualServing } from '../utils/chatFood';
import styles from '../style/components/ChatChoicesStyles';

/** "≈ 580 kcal / จาน" from our table for each dish it surely holds; the rest get no number. */
function useServingNotes(names) {
  const [notes, setNotes] = useState({});
  const key = names.join('\n');
  useEffect(() => {
    let active = true;
    if (!key) return undefined;
    matchDishes(names).then((matches) => {
      if (!active) return;
      setNotes(Object.fromEntries(matches.flatMap(({ confident, foods }, index) => {
        const one = confident && usualServing(foods[0]);
        if (!one || one.kcal == null) return [];
        return [[names[index], `≈ ${one.kcal.toLocaleString('th-TH')} kcal / ${one.unit === 'กรัม' ? '100 กรัม' : one.unit}`]];
      })));
    }).catch(() => { /* The rows still work without a number. */ });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return notes;
}

/**
 * Choices as full-width rows of text. options: [{ kind: 'dish' | 'ask', text, note }].
 * An 'ask' row is sent as the next message. A dish row asks about the dish, with a button that
 * adds it; with `pick` ("เพิ่มเมนูไหน") the whole row adds it.
 */
export default function ChatChoices({ options, pick = false, disabled, onSay, onAdd }) {
  const notes = useServingNotes(options.filter(({ kind }) => kind === 'dish').map(({ text }) => text));
  return (
    <View style={styles.list}>
      {pick && <Text style={styles.note}>เพิ่มเมนูไหน</Text>}
      {options.map((option) => {
        const { kind, text, note } = option;
        const dish = kind === 'dish';
        return (
          <View key={`${kind}:${text}`} style={[styles.row, disabled && styles.disabled]}>
            <Pressable accessibilityRole="button" disabled={disabled}
              accessibilityLabel={[pick ? `เพิ่ม ${text}` : dish ? `ถามเรื่อง ${text}` : text, note, notes[text]].filter(Boolean).join(' ')}
              onPress={() => (pick ? onAdd(option) : onSay(dish ? `ขอรายละเอียดเมนู${text}` : text))}
              style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
              <Text style={styles.text}>{text}</Text>
              {!!note && <Text style={styles.note}>{note}</Text>}
              {!!notes[text] && <Text style={styles.kcal}>{notes[text]}</Text>}
            </Pressable>
            {dish && !pick ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`เพิ่ม ${text} ในบันทึก`} disabled={disabled}
                onPress={() => onAdd(option)} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                <Ionicons name="add" size={18} color={colors.primary} />
                <Text style={styles.link}>เพิ่ม</Text>
              </Pressable>
            ) : <Ionicons name={pick ? 'add' : 'chevron-forward'} size={18} color={colors.inkMuted} style={styles.arrow} />}
          </View>
        );
      })}
    </View>
  );
}
