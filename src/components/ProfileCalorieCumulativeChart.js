import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { Text } from './AppText';
import { colors } from '../theme/colors';
import useDeviceLayout from '../utils/useDeviceLayout';
import { timeline, windowStart, inWindow, wheelWindow, panStart } from '../utils/mealTimeline';
import { TimelineControls, MealRows } from './MealTimelineDetails';
import { kcalAxis } from './charts/chartKit';
import styles from '../style/components/ProfileCalorieCumulativeChartStyles';
import ValueTag from './charts/ValueTag';

const PAD = { top: 39, right: 46, bottom: 34, left: 10 };
const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TICK_FONT = 12;

const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString('th-TH');
const dateKey = (date) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);
const minutesOfDay = (date) => date.getHours() * 60 + date.getMinutes();
const timeLabel = (minutes) => (
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
);
const formatDate = (key) => {
  const [, month, day] = String(key).split('-').map(Number);
  return `${day} ${THAI_MONTHS_SHORT[(month || 1) - 1]}`;
};

export default function ProfileCalorieCumulativeChart({
  entries = [],
  goalValue = null,
  dateRange = [],
}) {
  const [width, setWidth] = useState(0);
  // Fixed height per device class (mobile / tablet / desktop).
  const { chartHeight, isDesktop } = useDeviceLayout();
  const CHART_HEIGHT = chartHeight('cumulative');
  const [day, setDay] = useState(null);
  const [focus, setFocus] = useState(null);
  const [start, setStart] = useState(0);
  const [span, setSpan] = useState(1440);
  const end = start + span;
  const now = new Date();
  const groups = Object.create(null);
  for (const entry of entries) (groups[entry.dateKey] ||= []).push(entry);
  const dates = dateRange.filter(key => groups[key]?.length);
  const referenceDate = dates.includes(day) ? day : dates[dates.length - 1];
  const referenceIsToday = referenceDate === dateKey(now);
  const rows = timeline(groups[referenceDate] || []);
  const hasReference = rows.length > 0;
  const referenceTotal = rows[rows.length - 1]?.total || 0;
  const comparison = dates.filter(key => key !== referenceDate).map(key => timeline(groups[key]));
  const comparisonCount = comparison.length;
  const averageDayTotal = comparison.reduce((sum, list) => sum + (list[list.length - 1]?.total || 0), 0) / (comparisonCount || 1);
  const visible = inWindow(rows, start, end);
  const untimed = rows.filter(row => row.minute == null);
  const selected = visible.find(row => row.id === focus) || visible[visible.length - 1];
  const zoom = next => {
    const center = next > span ? start + span / 2 : selected?.minute ?? start + span / 2;
    setStart(windowStart(center, next));
    setSpan(next);
  };
  const { max: maxY, step: stepY } = kcalAxis(Math.max(referenceTotal, averageDayTotal));
  const plotWidth = Math.max(width - PAD.left - PAD.right, 1);
  const canvas = React.useRef(null);
  const drag = React.useRef(null);
  const canPan = Platform.OS === 'web' && span < 1440;
  const [dragging, setDragging] = useState(false);
  React.useEffect(() => {
    const node = canvas.current;
    if (!node || !canPan || !hasReference) return;
    const down = event => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      drag.current = { id: event.pointerId, x: event.clientX, start, moved: false };
    };
    const move = event => {
      const current = drag.current;
      if (!current || current.id !== event.pointerId || !(event.buttons & 1)) return;
      const dx = event.clientX - current.x;
      if (!current.moved) {
        if (Math.abs(dx) < 5) return;
        // Defer capture so a click without dragging still reaches the food point.
        node.setPointerCapture(event.pointerId);
        current.moved = true;
        setDragging(true);
      }
      setStart(panStart(current.start, span, dx, plotWidth));
    };
    const finish = event => {
      if (event.pointerId != null && drag.current?.id !== event.pointerId) return;
      drag.current = null;
      setDragging(false);
    };
    node.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', finish, true);
    window.addEventListener('blur', finish);
    return () => {
      node.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
      window.removeEventListener('blur', finish);
    };
  }, [canPan, hasReference, start, span, plotWidth]);
  const lastWheel = React.useRef(-Infinity);
  React.useEffect(() => {
    const node = canvas.current;
    if (Platform.OS !== 'web' || !node || !width || !hasReference) return;
    const wheel = event => {
      if (drag.current || !event.deltaY || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const ratio = (event.clientX - node.getBoundingClientRect().left - PAD.left) / plotWidth;
      const next = wheelWindow(start, span, ratio, event.deltaY);
      if (next.span === span && event.timeStamp - lastWheel.current > 250) return;
      event.preventDefault();
      if (next.span === span || event.timeStamp - lastWheel.current < 100) return;
      lastWheel.current = event.timeStamp;
      setStart(next.start);
      setSpan(next.span);
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [width, plotWidth, hasReference, start, span]);
  const plotHeight = CHART_HEIGHT - PAD.top - PAD.bottom;
  const baseY = PAD.top + plotHeight;
  const x = minute => PAD.left + plotWidth * (minute - start) / span;
  const y = value => baseY - value / maxY * plotHeight;
  const before = rows.reduce((sum, row) => row.minute != null && row.minute < start ? row.total : sum, 0);
  const until = referenceIsToday ? Math.min(end, Math.max(minutesOfDay(now), visible[visible.length - 1]?.minute ?? 0)) : end;
  const todayLine = 'M ' + x(start) + ' ' + y(before) +
    visible.map(row => ' H ' + x(row.minute) + ' V ' + y(row.total)).join('') + ' H ' + x(until);
  const averageLine = Array.from({ length: 25 }, (_, index) => {
    const minute = start + span * index / 24;
    const total = comparison.reduce((sum, list) => sum + list.reduce((n, row) =>
      row.minute != null && row.minute <= minute ? row.total : n, 0), 0);
    return (index ? 'L ' : 'M ') + x(minute) + ' ' + y(total / (comparisonCount || 1));
  }).join(' ');
  const gridCount = maxY / stepY;
  const ticks = plotWidth < 300 ? 2 : 4;
  const timeTicks = Array.from({ length: ticks + 1 }, (_, i) => start + Math.round(span * i / ticks));

  return (
    <View style={styles.wrap}>
      <View style={styles.summaryRow}>
        <View style={styles.total}>
          <Text style={styles.metricLabel}>
            {hasReference ? `รวม · ${referenceIsToday ? 'วันนี้' : formatDate(referenceDate)}` : 'ไม่มีบันทึก'}
          </Text>
          <Text style={[styles.summaryValue, { color: colors.primary }]}>
            {hasReference ? formatNumber(referenceTotal) : '–'}
            <Text style={styles.summaryUnit}> kcal</Text>
          </Text>
        </View>
        {comparisonCount > 0 && (
          <View style={styles.comparison}>
            <Text style={styles.metricLabel}>{`เฉลี่ยอีก ${comparisonCount} วัน`}</Text>
            <Text style={[styles.summaryValue, styles.summaryValueMuted]}>
              {formatNumber(averageDayTotal)}
              <Text style={styles.summaryUnit}> kcal</Text>
            </Text>
          </View>
        )}
      </View>

      {hasReference && <TimelineControls {...{ dates, referenceDate, start, span, zoom, setStart, formatDate }}
        changeDay={key => { setDay(key); setFocus(null); setStart(0); setSpan(1440); }} />}
      {hasReference && Platform.OS === 'web' && isDesktop && <Text style={styles.hint}>หมุนล้อเมาส์เพื่อซูม · เมื่อซูมเข้า คลิกค้างแล้วลากซ้ายหรือขวาเพื่อเลื่อนเวลา</Text>}
      {hasReference && (
        <View
          ref={canvas}
          onLayout={(event) => {
            const next = Math.round(event?.nativeEvent?.layout?.width || 0);
            if (next > 0 && next !== width) setWidth(next);
          }}
          style={[styles.canvas, canPan && { cursor: dragging ? 'grabbing' : 'grab', userSelect: 'none' }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`กราฟพลังงานสะสม${referenceDate ? ` ${formatDate(referenceDate)} ${formatNumber(referenceTotal)} กิโลแคลอรี่` : ''}${comparisonCount ? ` ค่าเฉลี่ยทั้งวัน ${formatNumber(averageDayTotal)} กิโลแคลอรี่` : ''}`}
          accessibilityHint={`เป้าหมายต่อวัน ${Number(goalValue) > 0 ? `${formatNumber(goalValue)} kcal` : 'ยังไม่ได้ตั้งค่า'}. ค่าเฉลี่ยคำนวณจาก ${comparisonCount} วันที่มีบันทึกอื่นในช่วงที่เลือก`}
        >
          {width > 0 && (
            <Svg width={width} height={CHART_HEIGHT}>
              <Defs>
                <LinearGradient id="cumulativeArea" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.primary} stopOpacity={0.26} />
                  <Stop offset="1" stopColor={colors.primary} stopOpacity={0} />
                </LinearGradient>
              </Defs>

              {timeTicks.map((minute) => (
                <Line key={minute} x1={x(minute)} x2={x(minute)} y1={PAD.top} y2={baseY}
                  stroke={colors.border} strokeDasharray="3,4" />
              ))}
              {Array.from({ length: gridCount + 1 }, (_, i) => i / gridCount).map((fraction) => (
                <React.Fragment key={fraction}>
                  <Line x1={PAD.left} x2={x(end)} y1={y(maxY * fraction)} y2={y(maxY * fraction)}
                    stroke={colors.border} />
                  <SvgText x={width - 1} y={y(maxY * fraction) + 4} textAnchor="end"
                    fontSize={TICK_FONT} fill={colors.inkMuted}>
                    {formatNumber(maxY * fraction)}
                  </SvgText>
                </React.Fragment>
              ))}

              {/* Comparison across the visible hours */}
              {comparisonCount > 0 && (
                <Path d={averageLine} fill="none" stroke={colors.inkFaint} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="5,5" strokeLinecap="round" strokeLinejoin="round" />
              )}

              {/* Carry the earlier meals into the visible window. */}
              {until >= start && rows.length > untimed.length && (
                <>
                  <Path d={`${todayLine} L ${x(until)} ${baseY} L ${x(start)} ${baseY} Z`} fill="url(#cumulativeArea)" />
                  <Path d={todayLine} fill="none" stroke={colors.primary} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                </>
              )}

              {selected && <Line x1={x(selected.minute)} x2={x(selected.minute)} y1={y(selected.total)} y2={baseY}
                stroke={colors.primary} strokeDasharray="3,3" />}
              {visible.map(row => (
                <Circle key={row.id} cx={x(row.minute)} cy={y(row.total)} r={selected === row ? 7 : 5}
                  fill={colors.primary} stroke={colors.surface} strokeWidth={2} />
              ))}
              {selected && <ValueTag x={x(selected.minute)} y={y(selected.total)} width={x(end) + 6}
                label={timeLabel(selected.minute) + ' · ' + formatNumber(selected.total)} />}
              {visible.map(row => (
                <Circle key={'hit-' + row.id} cx={x(row.minute)} cy={y(row.total)} r={14}
                  fill="transparent" onPress={() => setFocus(focus === row.id ? null : row.id)} />
              ))}
              {timeTicks.map((minute) => (
                <SvgText key={minute} x={x(minute)} y={CHART_HEIGHT - 6} fontSize={TICK_FONT}
                  fill={colors.inkMuted} textAnchor={minute === start ? 'start' : minute === end ? 'end' : 'middle'}>
                  {minute === 1440 ? '24:00' : timeLabel(minute)}
                </SvgText>
              ))}
            </Svg>
          )}
        </View>
      )}

      {hasReference && <MealRows key={referenceDate} {...{ visible, untimed, selected, focus, setFocus, timeLabel, comparisonCount }} />}
      {!comparisonCount && hasReference && (
        <Text style={styles.hint}>มีข้อมูลหนึ่งวันในช่วงนี้ จึงยังไม่มีค่าเฉลี่ยเปรียบเทียบ</Text>
      )}
      {!hasReference && (
        <Text style={styles.hint}>ลองเลือกช่วงวันที่มีการบันทึกอาหารเพื่อดูกราฟ</Text>
      )}
    </View>
  );
}
