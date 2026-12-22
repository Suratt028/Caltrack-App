import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Text } from './AppText';
import Card from './Card';
import styles from '../style/components/WeekOverviewCardStyles';
import { lastNDays, todayKey } from '../utils/calculations';
import { averageKcal, finishedDays, summarizeDays, weightChange } from '../utils/trendStats';

const formatNumber = (value) => Math.round(value).toLocaleString('th-TH');
const formatKg = (value) => Number(value).toLocaleString('th-TH', { maximumFractionDigits: 1 });

function Stat({ label, value, unit, note }) {
  return (
    <View
      style={styles.stat}
      accessible
      accessibilityLabel={[label, value, unit, note].filter(Boolean).join(' ')}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>
        {value}
        {value === '—' ? null : <Text style={styles.unit}> {unit}</Text>}
      </Text>
      {!!note && <Text style={styles.note}>{note}</Text>}
    </View>
  );
}

/** Home card: last 7 days at a glance (average, days within goal) and the latest weight. */
export default function WeekOverviewCard({ logsByDay, weightsByDay, goalKcal = 0, profileWeightKg, style }) {
  const today = todayKey();
  const finished = useMemo(
    () => finishedDays(summarizeDays(logsByDay, lastNDays(7), goalKcal, today)),
    [logsByDay, goalKcal, today]
  );
  const average = averageKcal(finished);
  const latestWeightKey = Object.keys(weightsByDay || {}).sort().pop();
  const weight = Number(latestWeightKey ? weightsByDay[latestWeightKey] : profileWeightKg) || null;
  const change = weightChange(weightsByDay);

  return (
    <Card style={style}>
      <Text style={styles.title}>7 วันล่าสุด</Text>
      <View style={styles.row}>
        <Stat label="เฉลี่ยต่อวัน" value={average == null ? '—' : formatNumber(average)} unit="kcal" />
        <Stat
          label="อยู่ในเป้า"
          value={goalKcal > 0 && finished.length ? `${finished.filter((day) => !day.overGoal).length}/${finished.length}` : '—'}
          unit="วัน"
        />
        <Stat
          label="น้ำหนักล่าสุด"
          value={weight == null ? '—' : formatKg(weight)}
          unit="กก."
          note={change == null ? '' : `${change > 0 ? '+' : ''}${formatKg(change)} กก. ใน 30 วัน`}
        />
      </View>
      <Text style={styles.footnote}>
        ไม่นับวันนี้และวันที่ไม่มีบันทึก
      </Text>
    </Card>
  );
}
