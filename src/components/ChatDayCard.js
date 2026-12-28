import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from './AppText';
import Banner from './Banner';
import CalorieRing from './CalorieRing';
import Card from './Card';
import MacroBar from './MacroBar';
import { MEALS, MEAL_LABEL } from './MealChips';
import TrendBarChart from './TrendBarChart';
import { sumDayTotals } from '../data/userDataTransforms';
import { colors } from '../theme/colors';
import { dayHeading, daysEndingOn, isNamedDay, withDay } from '../utils/chatDay';
import { getFoodDisplayName } from '../utils/foodDisplayName';
import { dayKeyDate, dayLabel } from '../utils/logDate';
import { thaiDate } from '../utils/thaiDate';
import { summarizeDays } from '../utils/trendStats';
import styles from '../style/components/ChatDayCardStyles';

const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString('th-TH');
const MACROS = [
  { key: 'protein', label: 'โปรตีน', color: colors.protein },
  { key: 'carbs', label: 'คาร์บ', color: colors.carbs },
  { key: 'fat', label: 'ไขมัน', color: colors.fat },
];

const goalsOf = (profile) => (Number(profile?.calorieGoal) > 0
  ? { kcal: Number(profile.calorieGoal), ...profile.macroGoals } : null);

/** "เหลือ 120 ก." or, in gold, "เกินเป้า 30 ก." */
function Balance({ eaten, goal, unit }) {
  const left = Math.round(goal - eaten);
  return (
    <Text style={left < 0 ? styles.over : styles.left}>
      {`${left < 0 ? 'เกินเป้า' : 'เหลือ'} ${formatNumber(Math.abs(left))} ${unit}`}
    </Text>
  );
}

/** One line of the day's real numbers, shown under an AI answer that was based on them. */
export function DayFacts({ day, today, logsByDay, profile }) {
  const totals = sumDayTotals(logsByDay[day]);
  const goals = goalsOf(profile);
  const amount = (key) => `${formatNumber(totals[key])}${goals ? `/${formatNumber(goals[key])}` : ''}`;
  return (
    <Text style={styles.facts}>
      {`${withDay('จากบันทึก', day, today)}: ${amount('kcal')} kcal · ${MACROS.map(({ key, label }) => `${label} ${amount(key)} ก.`).join(' · ')}`}
    </Text>
  );
}

function Summary({ entries, goals }) {
  const totals = sumDayTotals(entries);
  const groups = [...MEALS, { key: 'other', label: 'อื่น ๆ' }]
    .map(({ key, label }) => ({
      key, label, entries: entries.filter((entry) => (MEAL_LABEL[entry.meal] ? entry.meal : 'other') === key),
    }))
    .filter((group) => group.entries.length);
  return (
    <>
      <View>
        <Text style={styles.figure}>{formatNumber(totals.kcal)}<Text style={styles.unit}> kcal</Text></Text>
        {goals && (
          <Text style={styles.text}>
            {`จากเป้าหมาย ${formatNumber(goals.kcal)} · `}<Balance eaten={totals.kcal} goal={goals.kcal} unit="kcal" />
          </Text>
        )}
      </View>
      <View style={styles.section}>
        {MACROS.map(({ key, label }) => (
          <View key={key} style={styles.row}>
            <Text style={[styles.text, styles.grow]}>{label}</Text>
            <Text style={styles.text}>{`${formatNumber(totals[key])}${goals ? ` / ${formatNumber(goals[key])}` : ''} ก.`}</Text>
            {goals && <Balance eaten={totals[key]} goal={goals[key]} unit="ก." />}
          </View>
        ))}
      </View>
      {groups.map((group) => (
        <View key={group.key} style={styles.section}>
          <View style={styles.row}>
            <Text style={[styles.text, styles.grow, styles.strong]}>{group.label}</Text>
            <Text style={[styles.text, styles.strong]}>{`${formatNumber(sumDayTotals(group.entries).kcal)} kcal`}</Text>
          </View>
          {group.entries.map((entry, index) => (
            <View key={entry.id || index} style={styles.row}>
              <Text style={[styles.text, styles.grow]}>{getFoodDisplayName(entry.name)}</Text>
              <Text style={styles.text}>{formatNumber(entry.kcal)}</Text>
            </View>
          ))}
        </View>
      ))}
    </>
  );
}

function Charts({ day, today, logsByDay, goals }) {
  const totals = sumDayTotals(logsByDay[day]);
  const week = summarizeDays(logsByDay, daysEndingOn(day), goals?.kcal, today);
  return (
    <>
      {!!logsByDay[day]?.length && (goals ? (
        <View style={styles.rings}>
          <CalorieRing consumed={totals.kcal} goal={goals.kcal} size={140} strokeWidth={10} />
          <View style={styles.bars}>
            {MACROS.map(({ key, label, color }) => (
              <MacroBar key={key} label={label} consumed={totals[key]} goal={goals[key]} color={color} unit="ก." />
            ))}
          </View>
        </View>
      ) : (
        <Text style={styles.text}>
          {`${formatNumber(totals.kcal)} kcal · ${MACROS.map(({ key, label }) => `${label} ${formatNumber(totals[key])} ก.`).join(' · ')}`}
        </Text>
      ))}
      <View style={styles.section}>
        <Text style={[styles.text, styles.strong]}>{`${withDay('7 วัน ถึง', day, today)} (kcal)`}</Text>
        {week.some((item) => item.logged) ? (
          <TrendBarChart
            data={week.map((item) => ({
              date: item.date, value: item.logged ? item.kcal : null, highlight: item.isToday, over: item.overGoal,
            }))}
            selectedDate={day}
            goalValue={goals?.kcal}
            goalLabel={goals ? `เป้า ${formatNumber(goals.kcal)}` : ''}
            axisUnit="kcal"
            title={`พลังงาน 7 วัน ถึง ${thaiDate(dayKeyDate(day))}`}
          />
        ) : <Text style={styles.note}>ช่วง 7 วันนี้ยังไม่มีบันทึก</Text>}
      </View>
    </>
  );
}

/**
 * The chat's own answer: the chosen day's numbers or charts, drawn from the food log and
 * never from the AI's text. kind: 'summary' | 'charts'. logsState: see homeLogsState.
 */
export default function ChatDayCard({ kind, day, today, logsByDay, logsState, onRetry, profile }) {
  const entries = logsByDay[day] || [];
  const goals = goalsOf(profile);
  const heading = dayHeading(day, today);
  let body;
  if (logsState === 'error') {
    body = <Banner tone="error" message="โหลดบันทึกอาหารไม่สำเร็จ" actionTitle="ลองอีกครั้ง" onAction={onRetry} />;
  } else if (logsState === 'loading') {
    body = <ActivityIndicator accessibilityLabel="กำลังโหลดบันทึกอาหาร" color={colors.primary} />;
  } else {
    body = (
      <>
        {!entries.length && (
          <Text style={styles.text}>{`${dayLabel(day, today)} ยังไม่มีบันทึกอาหาร เพิ่มได้ที่หน้าบันทึก`}</Text>
        )}
        {kind === 'charts' && <Charts day={day} today={today} logsByDay={logsByDay} goals={goals} />}
        {kind === 'summary' && !!entries.length && <Summary entries={entries} goals={goals} />}
        {!!entries.length && (
          <Text style={styles.note}>
            {`แคลอรีและสารอาหารเป็นค่าประมาณ${goals ? '' : ' · ยังไม่ได้ตั้งเป้าหมายในโปรไฟล์'}`}
          </Text>
        )}
        {Number(profile?.age) < 18 && (
          <Text style={[styles.note, styles.warning]}>
            ผู้มีอายุต่ำกว่า 18 ปีควรปรึกษาแพทย์หรือนักกำหนดอาหารก่อนใช้เป้าหมายพลังงานหรือสารอาหารในแอป
          </Text>
        )}
      </>
    );
  }
  return (
    <Card style={styles.card}>
      <View>
        <Text accessibilityRole="header" style={styles.title}>
          {`${kind === 'charts' ? 'กราฟ' : 'สรุป'}${isNamedDay(day, today) ? '' : ' '}${heading.title}`}
        </Text>
        {!!heading.date && <Text style={styles.note}>{heading.date}</Text>}
      </View>
      {body}
    </Card>
  );
}
