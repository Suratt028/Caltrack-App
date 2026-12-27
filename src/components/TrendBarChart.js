import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './AppText';
import Svg, { Defs, LinearGradient, Stop, Rect, Line, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme/colors';
import { thaiDateLong } from '../utils/thaiDate';
import useDeviceLayout from '../utils/useDeviceLayout';
import styles from '../style/components/TrendBarChartStyles';
import ValueTag from './charts/ValueTag';
import { labelsThatFit } from './charts/chartKit';

const PAD = { top: 13, right: 12, bottom: 26, left: 48 };
const MIN_CHART_WIDTH = 240;

const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString('th-TH');
const dayNumber = (key) => String(Number(String(key).slice(8, 10)) || 0);

/** Round a value up to a friendly axis maximum (nearest 500 for kcal data). */
const niceMax = (values, step = 500) => {
  const max = Math.max(0, ...values);
  if (max <= 0) return step;
  return Math.ceil(max / step) * step;
};

function LegendItem({ color, outlined = false, line = false, label }) {
  const swatch = line ? styles.legendLine : [styles.legendSwatch, outlined ? styles.legendOutlined : { backgroundColor: color }];
  return (
    <View style={styles.legendItem}>
      <View style={swatch} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

/**
 * Vertical bar chart of energy per day with a dashed goal reference line,
 * per-bar numbers, a tag on the selected day, y-axis ticks in the given unit and a visually hidden
 * text alternative (data list) for screen readers.
 * data: [{ date, value (null = nothing logged), highlight (today), over (above goal) }]
 */
export default function TrendBarChart({
  data = [],
  selectedDate,
  onSelectDay,
  goalValue = null,
  goalLabel = '',
  axisUnit = 'กิโลแคลอรี',
  caption = '',
  title = '',
  description = '',
}) {
  const [hoverDate, setHoverDate] = useState(null);
  const [width, setWidth] = useState(0);
  // Fixed height per device class (mobile / tablet / desktop).
  const CHART_HEIGHT = useDeviceLayout().chartHeight('daily');

  const values = data.map((datum) => Number(datum.value) || 0);
  const safeGoal = Number(goalValue) > 0 ? Number(goalValue) : null;
  const maxY = niceMax(safeGoal ? [...values, safeGoal] : values, 500);

  const plotW = Math.max((width || MIN_CHART_WIDTH) - PAD.left - PAD.right, 60);
  const plotH = CHART_HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.min(48, slot * 0.80);
  const y = (value) => PAD.top + plotH - (Math.min(value, maxY) / maxY) * plotH;
  const ticks = Array.from({ length: 6 }, (_, i) => (i * maxY) / 5);
  const stepEvery = Math.max(1, Math.ceil(26 / slot));
  const activeIndex = data.findIndex((day) => day.date === (hoverDate || selectedDate));
  const active = data[activeIndex];

  // Past two weeks the bars are too thin for numbers; only today's or the last is printed.
  const dense = data.length > 14;
  const valueFont = slot >= 30 ? 10 : 9;
  const valueLabels = data.map((day, i) => ({
    i,
    day,
    text: formatNumber(day.value),
    x: PAD.left + slot * (i + 0.5),
    y: Math.max(y(Number(day.value) || 0) - 5, 9),
    w: formatNumber(day.value).length * valueFont * 0.56,
    always: day.highlight,
  })).filter(({ day, i }) => day.value != null && i !== activeIndex && (!dense || day.highlight || i === data.length - 1));
  const shownLabels = labelsThatFit(valueLabels);

  const onLayout = (event) => {
    const next = Math.round(event?.nativeEvent?.layout?.width || 0);
    if (next > 0 && Math.abs(next - width) > 1) {
      setWidth(next);
    }
  };

  const hasOver = data.some((datum) => datum.over);

  const altText = data.length
    ? data
        .map((datum) => (datum.value == null
          ? `วันที่ ${dayNumber(datum.date)}: ไม่มีบันทึก`
          : `วันที่ ${dayNumber(datum.date)}: ${formatNumber(datum.value)} ${axisUnit}${datum.over ? ' เกินเป้าหมาย' : ''}`))
        .join(' · ')
    : 'ไม่มีข้อมูลในช่วงนี้';

  return (
    <View style={styles.wrap}>
      <View
        onLayout={onLayout}
        style={[styles.canvas, { minHeight: CHART_HEIGHT }]}
        accessible={!onSelectDay}
        accessibilityRole="image"
        accessibilityLabel={`กราฟ ${title || 'แนวโน้มพลังงาน'}`}
        accessibilityHint={description || undefined}
      >
        {width > 0 && (
          <>
            <Svg width={width} height={CHART_HEIGHT}>
              <Defs>
                <LinearGradient id="dailyEnergy" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.barPast} />
                  <Stop offset="1" stopColor={colors.primary} />
                </LinearGradient>
                <LinearGradient id="dailyOver" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.carbs} stopOpacity={0.6} />
                  <Stop offset="1" stopColor={colors.carbs} />
                </LinearGradient>
              </Defs>
              {ticks.map((tick) => (
                <React.Fragment key={`tick-${tick}`}>
                  <Line
                    x1={PAD.left}
                    y1={y(tick)}
                    x2={width - PAD.right}
                    y2={y(tick)}
                    stroke={colors.border}
                    strokeWidth={1}
                  />
                  <SvgText
                    x={PAD.left - 6}
                    y={y(tick) + 4}
                    fontSize={10}
                    fill={colors.inkMuted}
                    textAnchor="end"
                  >
                    {formatNumber(tick)}
                  </SvgText>
                </React.Fragment>
              ))}

              {/* bars */}
              {data.map((datum, i) => {
                // A day with nothing logged keeps its slot but gets no bar.
                const empty = datum.value == null;
                const value = Number(datum.value) || 0;
                const cx = PAD.left + slot * i + slot / 2;
                const barH = Math.max(0, y(0) - y(value));
                const isLast = i === data.length - 1;
                const showDay = isLast || (i % stepEvery === 0 && data.length - 1 - i >= stepEvery);
                // Today is still in progress: mostly empty like its legend, so it
                // doesn't read as a finished day.
                const strength = datum.highlight ? 0.2 : active && i !== activeIndex ? 0.65 : 1;
                const fill = datum.over ? 'url(#dailyOver)' : 'url(#dailyEnergy)';
                return (
                  <React.Fragment key={datum.date}>
                    {!empty && (
                      <Rect
                        x={cx - barW / 2} y={y(value)} width={barW} height={barH}
                        rx={Math.min(5, barW / 3)} fill={fill}
                        fillOpacity={strength}
                        stroke={datum.highlight ? colors.primary : 'none'}
                        strokeWidth={Math.min(1.5, barW / 3)} strokeDasharray="4,3"
                      />
                    )}
                    {showDay && (
                      <SvgText
                        x={cx}
                        y={CHART_HEIGHT - 8}
                        fontSize={10}
                        fontWeight={datum.highlight ? '700' : '400'}
                        fill={datum.highlight ? colors.primaryDark : colors.inkMuted}
                        textAnchor="middle"
                      >
                        {dayNumber(datum.date)}
                      </SvgText>
                    )}
                  </React.Fragment>
                );
              })}

              {/* goal reference line — dark dashed so it never blends into a
                  gridline (the axis max is often the goal itself); never red */}
              {safeGoal != null && safeGoal <= maxY && (
                <React.Fragment key="goal-line">
                  <Line
                    x1={PAD.left}
                    y1={y(safeGoal)}
                    x2={width - PAD.right}
                    y2={y(safeGoal)}
                    stroke={colors.ink}
                    strokeOpacity={0.7}
                    strokeWidth={1.5}
                    strokeDasharray="6,5"
                  />
                </React.Fragment>
              )}
              {/* Above the goal line, with a card-coloured edge so the line can't strike them out. */}
              {[...shownLabels].map(({ day, text, x, y: baseline }) => [true, false].map((edge) => (
                <SvgText key={`${day.date}-${edge}`} x={x} y={baseline} fontSize={valueFont} fontWeight="600" textAnchor="middle"
                  fill={edge ? colors.card : colors.ink} stroke={edge ? colors.card : 'none'} strokeWidth={edge ? 3 : 0}>
                  {text}
                </SvgText>
              )))}
              {active?.value != null && (
                <ValueTag x={PAD.left + slot * (activeIndex + 0.5)} y={Math.max(36, y(active.value))}
                  width={width} minX={PAD.left} label={['วันที่ ' + dayNumber(active.date), formatNumber(active.value)].join(' · ')} />
              )}
            </Svg>
            {onSelectDay && data.map((day, index) => day.value != null && (
              <Pressable
                key={day.date}
                accessibilityRole="button"
                accessibilityLabel={[
                  thaiDateLong(`${day.date}T00:00`), formatNumber(day.value), axisUnit,
                  day.over && 'เกินเป้าหมาย', day.highlight && 'วันนี้ยังบันทึกไม่ครบวัน',
                ].filter(Boolean).join(' ')}
                accessibilityState={{ selected: day.date === selectedDate }}
                onPress={() => onSelectDay(day.date)}
                onHoverIn={() => setHoverDate(day.date)}
                onHoverOut={() => setHoverDate(null)}
                style={{ position: 'absolute', left: PAD.left + slot * index, width: slot, top: 0, bottom: 0 }}
              />
            ))}
          </>
        )}
      </View>

      {safeGoal != null && (
        <View style={styles.legend}>
          <LegendItem color={colors.primary} label="ในเป้า" />
          {hasOver && <LegendItem color={colors.carbs} label="เกินเป้า" />}
          {data.some((datum) => datum.highlight && datum.value != null) && (
            <LegendItem outlined label="วันนี้ (ยังไม่ครบ)" />
          )}
          {/* Named here, not on the line, where it covered the bars' own numbers. */}
          {!!goalLabel && <LegendItem line label={goalLabel} />}
        </View>
      )}

      {!!caption && <Text style={styles.caption}>{caption}</Text>}

      {/* Visually hidden data list — the accessible alternative to the graphic */}
      <Text style={styles.srOnly} accessibilityLabel={altText}>
        {altText}
      </Text>
    </View>
  );
}
