import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from './AppText';
import Banner from './Banner';
import Card from './Card';
import EntryDayPicker from './EntryDayPicker';
import FoodScanReview from './FoodScanReview';
import MealChips, { MEAL_LABEL } from './MealChips';
import { todayKey } from '../utils/calculations';
import { dayLabel } from '../utils/logDate';
import { reviewName } from '../utils/scanReview';
import styles from '../style/components/TextEntryReviewStyles';

const DAY_PROBLEMS = {
  future: 'ยังบันทึกอาหารล่วงหน้าไม่ได้ เลือกวันนี้หรือวันที่ผ่านมา',
  unclear: 'ไม่แน่ใจว่าหมายถึงวันไหน เลือกวันที่บันทึก',
};

/**
 * Checks the foods of one day and meal from a typed or spoken sentence before they are
 * saved: a log entry holds one of each, so a longer sentence comes here group by group
 * (give each its own `key`). What the sentence doesn't say comes from the page
 * (`pageMeal`, `pageDay`); what it says unclearly is left for the user to choose.
 *
 * @param {object} props
 * @param {{ text: string, groups: object[], index: number, unsure: boolean, aiUnavailable: boolean }} props.split
 * @param {string|null} props.pageDay  a past day's key, or null for today
 * @param {(entry: object, dateKey: string|undefined, retryKey: string) => Promise} props.addFoodLog
 * @param {(savedTo: string) => void} props.onSaved
 */
export default function TextEntryReview({ split, pageMeal, pageDay, addFoodLog, onSaved, onCancel }) {
  const { text, groups, index, unsure, aiUnavailable } = split;
  const group = groups[index];
  const today = todayKey();
  const daySaid = group.dayStatus !== 'unsaid';
  // undefined: today at the moment of saving. null: the user has to choose.
  const [day, setDay] = useState(daySaid ? group.dateKey : pageDay || undefined);
  // The page's meal goes with the page's day, not with another day the sentence names.
  const [meal, setMeal] = useState(group.meal || (!daySaid || group.dateKey === today ? pageMeal : null));
  const [reviewKey] = useState(() => `text_${Date.now()}_${index}`);
  const shownDay = day === undefined ? today : day;

  const save = async ({ items, totals }) => {
    await addFoodLog(
      { name: reviewName(items), meal, ...totals, items, servings: 1, source: 'text_entry' },
      day || undefined,
      reviewKey
    );
    onSaved(`${MEAL_LABEL[meal]} (${dayLabel(shownDay, today)})`);
  };

  return (
    <Card>
      <Text style={styles.text}>
        {`“${text}”${groups.length > 1 ? ` · มื้อที่ ${index + 1} จาก ${groups.length}` : ''}`}
      </Text>
      {aiUnavailable && (
        <Banner tone="warning" message="ตอนนี้ AI ช่วยแยกไม่ได้ ระบบแยกแบบง่ายให้แทน ตรวจว่ารายการครบไหม" style={styles.section} />
      )}
      {unsure && !aiUnavailable && (
        <Banner tone="info" message="ระบบแยกรายการตามที่พิมพ์ ตรวจว่ารายการครบไหม" style={styles.section} />
      )}
      {!shownDay && Boolean(DAY_PROBLEMS[group.dayStatus]) && (
        <Banner tone="warning" icon="calendar-outline" message={DAY_PROBLEMS[group.dayStatus]} style={styles.section} />
      )}
      <View style={styles.section}>
        <EntryDayPicker value={shownDay} onChange={setDay} />
      </View>
      <View style={styles.section}>
        <MealChips value={meal} onChange={setMeal} />
      </View>
      <FoodScanReview
        analysis={{ source: 'text_entry', items: group.items }}
        onConfirm={save}
        onReset={onCancel}
        saveBlocked={!shownDay ? 'เลือกวันที่บันทึกก่อน' : !meal ? 'เลือกมื้ออาหารก่อนบันทึก' : ''}
        // Once part of the sentence is saved, editing it would save that part again.
        cancelTitle={index === 0 ? 'กลับไปแก้ข้อความ' : 'ไม่บันทึกมื้อที่เหลือ'}
      />
    </Card>
  );
}
