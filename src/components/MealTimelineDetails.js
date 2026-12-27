import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { colors, size } from '../theme/colors';
import { API_BASE_URL } from '../config';
import { authHeaders, fetchWithTimeout } from '../services/atlasService';

import { spans } from '../utils/mealTimeline';
import { entryServing } from '../utils/logEntry';
const number = value => Number(value).toLocaleString('th-TH', { maximumFractionDigits: 2 });

function Button({ icon, label, onPress, disabled }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.button, { opacity: disabled ? 0.35 : pressed ? 0.65 : 1 }]}>
      {icon ? <Ionicons name={icon} size={19} color={colors.primary} /> : <Text style={s.bold}>{label}</Text>}
    </Pressable>
  );
}

export function TimelineControls({ dates, referenceDate, start, span, zoom, setStart, changeDay, formatDate }) {
  const day = dates.indexOf(referenceDate);
  const level = spans.indexOf(span);
  return (
    <View style={[s.row, { justifyContent: 'space-between', marginTop: 8 }]}>
      <View style={s.row}>
        <Button icon="chevron-back" label="วันก่อนที่มีบันทึก" disabled={!day} onPress={() => changeDay(dates[day - 1])} />
        <Text style={s.bold}>{formatDate(referenceDate)}</Text>
        <Button icon="chevron-forward" label="วันถัดไปที่มีบันทึก" disabled={day === dates.length - 1} onPress={() => changeDay(dates[day + 1])} />
      </View>
      <View style={s.row}>
        <Button icon="remove" label="ซูมออก" disabled={!level} onPress={() => zoom(spans[level - 1])} />
        <Text style={s.bold}>{span < 60 ? '30 นาที' : span / 60 + ' ชม.'}</Text>
        <Button icon="add" label="ซูมเข้า" disabled={level === spans.length - 1} onPress={() => zoom(spans[level + 1])} />
        {level > 0 && <>
          <Button icon="arrow-back" label="เลื่อนเวลากลับ" disabled={!start} onPress={() => setStart(Math.max(0, start - span / 2))} />
          <Button icon="arrow-forward" label="เลื่อนเวลาไปข้างหน้า" disabled={start + span >= 1440}
            onPress={() => setStart(Math.min(1440 - span, start + span / 2))} />
          <Button label="เต็มวัน" onPress={() => zoom(1440)} />
        </>}
      </View>
    </View>
  );
}

function ScanPhoto({ id }) {
  const [uri, setUri] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetchWithTimeout(API_BASE_URL + '/scan-images/' + encodeURIComponent(id), { headers: authHeaders() });
        if (!response.ok) throw new Error();
        const { scan } = await response.json();
        if (!scan?.imageBase64 || !/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(scan.mimeType)) throw new Error();
        if (active) setUri('data:' + scan.mimeType + ';base64,' + scan.imageBase64);
      } catch {
        if (active) setUri(false);
      }
    }
    load();
    return () => { active = false; };
  }, [id, attempt]);
  if (uri === null) return <Text style={s.note}>กำลังโหลดรูปสแกน…</Text>;
  if (!uri) return <Button label="โหลดรูปไม่ได้ · ลองอีกครั้ง" onPress={() => { setUri(null); retry(attempt + 1); }} />;
  return <Image source={{ uri }} accessibilityLabel="รูปอาหารที่สแกน" resizeMode="contain"
    style={{ width: '100%', maxWidth: 340, height: 220, borderRadius: 12 }} onError={() => setUri(false)} />;
}

const nutrients = [
  ['protein', 'โปรตีน'], ['carbs', 'คาร์บ'], ['fat', 'ไขมัน'], ['fiber', 'ใยอาหาร'], ['sugar', 'น้ำตาล'],
  ['sodium', 'โซเดียม', 'มก.'], ['calcium', 'แคลเซียม', 'มก.'], ['iron', 'ธาตุเหล็ก', 'มก.'], ['vitaminC', 'วิตามินซี', 'มก.'],
];

function portion(entry) {
  // The food's own unit first ("2 ลูก ≈ 140 กรัม"), the same text as on Home.
  const serving = entry.unit && entryServing(entry);
  if (serving) return serving;
  const items = Array.isArray(entry.items) ? entry.items : [];
  const grams = entry.grams ?? (items.length && items.every(item => item?.grams > 0)
    ? items.reduce((sum, item) => sum + Number(item.grams), 0) : null);
  if (grams > 0) return number(grams) + ' กรัม';
  return entry.servings ? number(entry.servings) + ' ' + (entry.unit || 'ส่วน') : 'ไม่ระบุปริมาณ';
}

function Details({ entry }) {
  const panel = React.useRef(null);
  useEffect(() => {
    panel.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return (
    <View ref={panel} style={[s.details, { scrollMarginBottom: 80 }]}>
      {entry.scanId ? <ScanPhoto key={entry.scanId} id={entry.scanId} /> :
        entry.source === 'gemini_vision' && <Text style={s.note}>ไม่มีรูปสแกนที่เก็บไว้</Text>}
      {Array.isArray(entry.items) && entry.items.map((item, i) => item && (
        <Text key={i} style={s.bold}>{item.name} · {portion(item)}
          {item.nutrition?.kcal != null ? ' · ' + number(item.nutrition.kcal) + ' kcal' : ''}</Text>
      ))}
      <Text style={s.bold}>สารอาหารรวมในบันทึกนี้</Text>
      <View style={s.row}>
        {nutrients.map(([key, label, unit = 'ก.']) => (
          <View key={key} style={s.metric}>
            <Text style={s.note}>{label}</Text>
            <Text style={s.bold}>{entry[key] == null ? '—' : number(entry[key]) + ' ' + unit}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function MealRows({ visible, untimed, selected, focus, setFocus, timeLabel, comparisonCount }) {
  return (
    <View style={{ marginTop: 12, gap: 6 }}>
      <Text style={s.note}>แตะจุดหรือรายการเพื่อดูรายละเอียด{comparisonCount ? ' · เส้นประแสดงค่าเฉลี่ยวันอื่น' : ''}</Text>
      {!visible.length && <Text style={s.note}>ไม่มีบันทึกที่ระบุเวลาในช่วงนี้</Text>}
      {[...visible, ...untimed].map(row => {
        const open = focus === row.id;
        const entry = row.entry;
        return (
          <View key={row.id}>
            {row === untimed[0] && <Text style={s.note}>ไม่ระบุเวลา · รวมในยอดทั้งวัน แต่ไม่แสดงบนกราฟ</Text>}
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
              onPress={() => setFocus(open ? null : row.id)}
              style={({ pressed }) => [s.log, (pressed || open || selected === row) && { backgroundColor: colors.mint }]}>
              <Text style={s.bold}>{row.minute == null ? '—' : timeLabel(row.minute)}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.bold}>{entry.name || 'อาหาร'}</Text>
                <Text style={s.note}>{portion(entry)}</Text>
              </View>
              <Text style={s.bold}>+{number(row.kcal)} kcal</Text>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} color={colors.primary} size={16} />
            </Pressable>
            {open && <Details entry={entry} />}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  button: { minWidth: size.touch, minHeight: size.touch, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  bold: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  note: { color: colors.inkMuted, fontSize: 13 },
  log: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  details: { gap: 12, padding: 12, borderBottomWidth: 1, borderColor: colors.border },
  metric: { padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, minWidth: 104, flexGrow: 1 },
});
