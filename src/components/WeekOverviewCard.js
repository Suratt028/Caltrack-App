import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Text } from './AppText';
import Card from './Card';
import { colors, spacing, typography } from '../theme/colors';
import { lastNDays, todayKey } from '../utils/calculations';
import { averageKcal, finishedDays, summarizeDays, weightChange } from '../utils/trendStats';

const formatNumber = (value) => Math.round(value).toLocaleString('th-TH');
const formatKg = (value) => Number(value).toLocaleString('th-TH', { maximumFractionDigits: 1 });

function Stat({ label, value, unit, note }) {
  return (
    <View
      style={{ flexGrow: 1, flexBasis: 90, minWidth: 0 }}
      accessible
      accessibilityLabel={[label, value, unit, note].filter(Boolean).join(' ')}
    >
      <Text style={{ fontSize: 12, color: colors.inkMuted }}>{label}</Text>
      <Text style={{ fontSize: 20, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] }}>
        {value}
        {value === '—' ? null : <Text style={{ fontSize: 12, fontWeight: '500', color: colors.inkMuted }}> {unit}</Text>}
      </Text>
      {!!note && <Text style={{ fontSize: 12, color: colors.inkMuted }}>{note}</Text>}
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
      <Text style={{ ...typography.h3, color: colors.ink, marginBottom: spacing.sm }}>7 วันล่าสุด</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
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
      <Text style={{ fontSize: 12, color: colors.inkMuted, marginTop: spacing.sm }}>
        ไม่นับวันนี้และวันที่ไม่มีบันทึก
      </Text>
    </Card>
  );
}
