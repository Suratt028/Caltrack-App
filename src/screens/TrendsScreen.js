import React, { useEffect, useMemo, useState } from 'react';
import { AppState, View, Pressable, Platform, useWindowDimensions } from 'react-native';
import { nextMidnightDelay } from '../utils/homeMeal';
import { Text } from '../components/AppText';
import { TextInput } from '../components/AppTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../theme/colors';
import { useFoodLogs, useProfile, useWeights } from '../data/useUserData';
import { calculateAgeBasedMacroGoals, calculateBMI, lastNDays, todayKey } from '../utils/calculations';
import { averageKcal, finishedDays, summarizeDays } from '../utils/trendStats';
import Card from '../components/Card';
import PrimaryButton from '../components/PrimaryButton';
import Banner from '../components/Banner';
import EmptyState from '../components/EmptyState';
import ScreenScroll from '../components/ScreenScroll';
import SegmentedControl from '../components/SegmentedControl';
import TrendStatCard from '../components/TrendStatCard';
import ProfileCalorieCumulativeChart from '../components/ProfileCalorieCumulativeChart';
import MacroGroupedChart from '../components/MacroGroupedChart';
import WeightTrendChart from '../components/WeightTrendChart';
import BmiTrendChart from '../components/BmiTrendChart';
import WeightOutlookCard from '../components/WeightOutlookCard';
import TrendBarChart from '../components/TrendBarChart';
import TrendDataTable from '../components/TrendDataTable';
import styles from '../style/screens/TrendsScreenStyles';

// Averages and comparisons mislead with fewer days; the daily bars show from the first one.
const MIN_DAYS_FOR_AVERAGE = 3;

const RANGE_OPTIONS = [
  { value: '7', label: '7 วัน' },
  { value: '14', label: '14 วัน' },
  { value: '30', label: '30 วัน' },
  { value: 'custom', label: 'เลือกช่วง' },
];

const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const THAI_MONTHS_LONG = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString('th-TH');
const parseKey = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
};
// Real calendar dates only, so 2026-02-31 or 2026-13-01 is reported as invalid.
const isDateKey = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const date = parseKey(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const shiftKey = (key, delta) => {
  const date = parseKey(key);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
};
const dayNumber = (key) => String(parseKey(key).getUTCDate());
const shortDateFull = (key) => {
  const date = parseKey(key);
  return `${date.getUTCDate()} ${THAI_MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCFullYear() + 543}`;
};

function MetricHeading({ icon, title, color = colors.primary }) {
  return (
    <View style={styles.metricHeading}>
      <Ionicons name={icon} size={22} color={color} />
      <Text style={styles.metricTitle}>{title}</Text>
    </View>
  );
}

export default function TrendsScreen({ navigation }) {
  const { profile } = useProfile();
  const { logsByDay, isLogsError, isLogsLoading, retryLogs } = useFoodLogs();
  const { weightsByDay, logWeight } = useWeights();
  const { width: windowWidth } = useWindowDimensions();
  // Mirrors the web breakpoints: controls sit side by side from sm (640),
  // stat cards form a row from lg (1024).
  const isSmUp = windowWidth >= 640;
  const isLgUp = windowWidth >= 1024;
  // Desktop web follows the Figma "Desktop web trends" layout.
  const isDesktop = Platform.OS === 'web' && isLgUp;

  const [range, setRange] = useState('7');
  const [rangeOffset, setRangeOffset] = useState(0);
  const [customFrom, setCustomFrom] = useState(() => lastNDays(7)[0]);
  const [customTo, setCustomTo] = useState(() => lastNDays(7)[6]);
  const [weightInput, setWeightInput] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);
  const [weightNotice, setWeightNotice] = useState('');
  const [weightError, setWeightError] = useState('');
  const [selectedMacroDate, setSelectedMacroDate] = useState(null);

  const [today, setToday] = useState(() => todayKey());
  useEffect(() => {
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday(todayKey(now));
      timer = setTimeout(refresh, nextMidnightDelay(now) + 50);
    };
    refresh();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => { clearTimeout(timer); sub.remove(); };
  }, []);
  const goal = Number(profile?.calorieGoal) > 0 ? Number(profile.calorieGoal) : null;
  const macroGoals = goal ? profile?.macroGoals || calculateAgeBasedMacroGoals(goal, profile) : null;
  const windowLength = Number(range) || 7;

  // Selected window: last 7 / 30 days (optionally shifted back) or a custom range.
  const days = useMemo(() => {
    if (range === 'custom') {
      if (!isDateKey(customFrom) || !isDateKey(customTo) || customFrom > customTo ||
          customTo > today || customTo > shiftKey(customFrom, 59)) return [];
      const out = [];
      let cursor = customFrom;
      let guard = 0;
      while (cursor <= customTo && out.length < 60 && guard < 400) {
        out.push(cursor);
        cursor = shiftKey(cursor, 1);
        guard += 1;
      }
      return out;
    }
    const back = rangeOffset * windowLength;
    const base = lastNDays(windowLength);
    return back > 0 ? base.map((key) => shiftKey(key, -back)) : base;
  }, [range, rangeOffset, windowLength, customFrom, customTo, today]);

  const rangeDays = useMemo(() => summarizeDays(logsByDay, days, goal || 0, today), [logsByDay, days, goal, today]);
  const dayData = useMemo(() => rangeDays.filter((day) => day.logged), [rangeDays]);

  const loggedDays = dayData;
  const showAverages = loggedDays.length >= MIN_DAYS_FOR_AVERAGE;
  const avgKcal = averageKcal(loggedDays) || 0;
  const completeDays = useMemo(() => finishedDays(rangeDays), [rangeDays]);
  const prevAvgKcal = averageKcal(completeDays) || 0;
  const withinGoalText = goal
    ? `${completeDays.filter((day) => !day.overGoal).length} / ${completeDays.length} วัน`
    : '—';
  // Headline average: finished days only, so a half-logged today doesn't drag it down.
  const headlineAvg = completeDays.length ? prevAvgKcal : avgKcal;
  const headlineNote = completeDays.length === loggedDays.length
    ? 'จากวันที่บันทึกเท่านั้น'
    : completeDays.length
      ? 'ไม่นับวันนี้ที่ยังไม่ครบวัน · จากวันที่บันทึกเท่านั้น'
      : 'มีแค่วันนี้ที่ยังไม่ครบวัน';
  const selectedDay = dayData.find((day) => day.date === selectedMacroDate)
    || dayData[dayData.length - 1]
    || null;

  const firstDay = days[0];
  const lastDay = days[days.length - 1];

  const rangeLabel = useMemo(() => {
    if (range === 'custom') return 'กำหนดช่วงเอง';
    if (!firstDay || !lastDay) return '';
    if (firstDay.slice(0, 7) === lastDay.slice(0, 7)) {
      const from = parseKey(firstDay);
      const to = parseKey(lastDay);
      return `${from.getUTCDate()} – ${to.getUTCDate()} ${THAI_MONTHS_SHORT[to.getUTCMonth()]} ${to.getUTCFullYear() + 543}`;
    }
    return `${shortDateFull(firstDay)} – ${shortDateFull(lastDay)}`;
  }, [range, firstDay, lastDay]);

  const statsBody = useMemo(() => {
    if (!firstDay || !lastDay) return '';
    if (firstDay.slice(0, 7) === lastDay.slice(0, 7)) {
      const to = parseKey(lastDay);
      return `ข้อมูลจาก ${dayNumber(firstDay)}–${dayNumber(lastDay)} ${THAI_MONTHS_LONG[to.getUTCMonth()]} ${to.getUTCFullYear() + 543}`;
    }
    return `ข้อมูลจาก ${shortDateFull(firstDay)} – ${shortDateFull(lastDay)}`;
  }, [firstDay, lastDay]);

  const customError = range !== 'custom' || days.length > 0
    ? ''
    : isDateKey(customFrom) && isDateKey(customTo)
      ? customFrom > customTo ? 'วันเริ่มต้นต้องไม่เกินวันสิ้นสุด'
        : customTo > today ? 'วันสิ้นสุดต้องไม่เกินวันนี้' : 'เลือกได้สูงสุด 60 วันต่อครั้ง'
      : 'กรอกวันที่ให้ครบ เช่น 2026-12-31';

  const canGoForward =
    range === 'custom'
      ? days.length > 0 && shiftKey(customTo, days.length) <= today
      : rangeOffset > 0;

  const moveRange = (direction) => {
    if (range === 'custom') {
      if (!days.length) return;
      const step = Math.max(days.length, 1);
      const nextFrom = shiftKey(customFrom, direction * step);
      const nextTo = shiftKey(customTo, direction * step);
      if (direction > 0 && nextTo > today) return;
      setCustomFrom(nextFrom);
      setCustomTo(nextTo);
      return;
    }
    setRangeOffset((prev) => (direction < 0 ? prev + 1 : Math.max(prev - 1, 0)));
  };

  const calorieEntries = useMemo(
    () => Object.entries(logsByDay).flatMap(([dateKey, entries]) =>
      entries.map((entry) => ({
        ...entry,
        dateKey,
        loggedAt: entry.loggedAt || entry.time,
        kcal: entry.kcal,
      }))
    ),
    [logsByDay]
  );
  const macroData = useMemo(
    () =>
      dayData.map((day) => ({
        date: day.date,
        partial: day.isToday,
        kcal: day.kcal,
        macros: { protein: day.protein, carbs: day.carbs, fat: day.fat },
      })),
    [dayData]
  );
  // Every day in the range keeps its slot, so gaps in logging stay visible.
  const dailyBars = useMemo(
    () => rangeDays.map((day) => ({
      date: day.date,
      value: day.logged ? day.kcal : null,
      highlight: day.isToday,
      over: day.overGoal,
    })),
    [rangeDays]
  );
  const weightPoints = useMemo(
    () =>
      Object.entries(weightsByDay)
        .sort(([a], [b]) => (a > b ? 1 : -1))
        .slice(-14)
        .map(([date, weight]) => ({ date, weight })),
    [weightsByDay]
  );
  const bmiPoints = useMemo(
    () => weightPoints
      .map((point) => ({ ...point, bmi: calculateBMI(point.weight, profile?.heightCm) }))
      .filter((point) => Number.isFinite(point.bmi)),
    [weightPoints, profile?.heightCm]
  );

  const saveWeight = async () => {
    if (savingWeight) return;
    const val = Number(weightInput.replace(',', '.'));
    if (!val || val < 20 || val > 400) {
      setWeightNotice('');
      setWeightError('กรอกน้ำหนักเป็นตัวเลขระหว่าง 20–400 กก.');
      return;
    }
    setWeightError('');
    setWeightNotice('');
    setSavingWeight(true);
    try {
      await logWeight(val);
      setWeightInput('');
      setWeightNotice(`บันทึกน้ำหนัก ${val} กก. แล้ว`);
    } catch (error) {
      setWeightError(error?.message || 'บันทึกน้ำหนักไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSavingWeight(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenScroll title="แนวโน้ม" contentContainerStyle={styles.content}>
        <View style={isDesktop ? styles.headerRow : undefined}>
          <View style={isDesktop ? styles.headerText : undefined}>
            <Text accessibilityRole="header" style={styles.screenTitle}>แนวโน้ม</Text>
          </View>
          {isDesktop && (
            <View style={styles.dateChip}>
              <Ionicons name="calendar-outline" size={16} color={colors.primary} />
              <Text style={styles.dateChipText}>{shortDateFull(today)}</Text>
            </View>
          )}
        </View>

        {/* Range picker + date navigator */}
        <View style={[styles.controlsRow, isDesktop && styles.controlsRowWide]}>
          <View style={[styles.segmentWrap, isDesktop && styles.segmentWide]}>
            <SegmentedControl
              label="เลือกช่วงเวลาของแนวโน้ม"
              muted
              size="sm"
              options={RANGE_OPTIONS}
              value={range}
              onChange={(next) => {
                setRange(next);
                setRangeOffset(0);
              }}
            />
          </View>

          <View style={[styles.navigator, isDesktop && styles.navigatorWide]}>
            <Pressable
              onPress={() => moveRange(-1)}
              accessibilityRole="button"
              accessibilityLabel="ช่วงก่อนหน้า"
              style={({ pressed }) => [styles.navBtn, pressed && styles.navBtnPressed]}
            >
              <Ionicons name="chevron-back" size={20} color={colors.primary} />
            </Pressable>
            <Text style={styles.navLabel} numberOfLines={1}>
              {rangeLabel || 'กำหนดช่วงเอง'}
            </Text>
            <Pressable
              onPress={() => moveRange(1)}
              disabled={!canGoForward}
              accessibilityRole="button"
              accessibilityLabel="ช่วงถัดไป"
              style={({ pressed }) => [
                styles.navBtn,
                pressed && canGoForward && styles.navBtnPressed,
                !canGoForward && styles.navBtnDisabled,
              ]}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        {/* Custom range inputs */}
        {range === 'custom' && (
          <Card style={styles.customCard}>
            <View style={styles.customRow}>
              <View style={styles.fieldWrap}>
                <Text style={styles.fieldLabel}>ตั้งแต่</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={customFrom}
                  onChangeText={setCustomFrom}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.inkFaint}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="numbers-and-punctuation"
                  accessibilityLabel="วันเริ่มต้นช่วง (YYYY-MM-DD)"
                />
              </View>
              <View style={styles.fieldWrap}>
                <Text style={styles.fieldLabel}>ถึง</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={customTo}
                  onChangeText={setCustomTo}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.inkFaint}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="numbers-and-punctuation"
                  accessibilityLabel="วันสิ้นสุดช่วง (YYYY-MM-DD)"
                />
              </View>
            </View>
            <Text style={styles.customHint}>กรอกวันที่แบบ ปี-เดือน-วัน (ค.ศ.) แสดงได้สูงสุด 60 วันต่อครั้ง</Text>
            {customError ? <Banner tone="error" message={customError} style={styles.bannerSpacing} /> : null}
          </Card>
        )}

        {isLogsError ? (
          <Card>
            <Banner tone="error" message="โหลดบันทึกอาหารไม่สำเร็จ" />
            <PrimaryButton title="ลองใหม่" onPress={() => retryLogs()} />
          </Card>
        ) : isLogsLoading ? <Text>กำลังโหลดบันทึกอาหาร…</Text> : customError ? null : (
        <>
        <Card style={styles.chartCard}>
          <MetricHeading icon="flame" title="พลังงานสะสม" />
          <ProfileCalorieCumulativeChart
            key={days.join(',')}
            entries={calorieEntries}
            goalValue={goal || undefined}
            dateRange={days}
          />
          {showAverages && !isDesktop && (
            <View style={styles.averageStrip} accessible accessibilityHint={headlineNote}>
              <Ionicons name="stats-chart" size={20} color={colors.primary} />
              <Text style={styles.averageTitle}>พลังงานเฉลี่ยต่อวัน</Text>
              <Text style={styles.averageValue}>{formatNumber(headlineAvg)} kcal</Text>
            </View>
          )}
        </Card>

        {!loggedDays.length ? (
          <>
            <Card style={styles.tipCard}>
              <EmptyState
                icon="leaf-outline"
                title="ยังมีข้อมูลไม่พอสำหรับดูแนวโน้ม"
                message={`เริ่มบันทึกจากมื้อที่สะดวกได้เลย กราฟรายวันแสดงตั้งแต่วันแรก ส่วนค่าเฉลี่ยแสดงเมื่อบันทึกครบ ${MIN_DAYS_FOR_AVERAGE} วัน`}
              />
            </Card>

            <Card style={styles.tipCard}>
              <Text style={styles.cardTitle}>ช่วงนี้ยังไม่มีวันที่บันทึก</Text>
              <Text style={styles.cardBody}>
                ไม่แสดงกราฟหรือค่าเฉลี่ยแทนข้อมูลที่หายไป คุณเริ่มใหม่ได้ทุกเมื่อ ไม่ต้องย้อนบันทึกให้ครบ
              </Text>
            </Card>

            <PrimaryButton
              title={calorieEntries.length ? 'บันทึกอาหาร' : 'บันทึกอาหารมื้อแรก'}
              icon="restaurant-outline"
              onPress={() => navigation.navigate('Log')}
              style={styles.cta}
            />
          </>
        ) : (
          <>
            {!showAverages && (
              <Text style={styles.dayStats}>
                {`บันทึก ${loggedDays.length} วัน · ค่าเฉลี่ยและจำนวนวันที่อยู่ในเป้าจะแสดงเมื่อบันทึกครบ ${MIN_DAYS_FOR_AVERAGE} วัน`}
              </Text>
            )}

            {/* Stat cards (desktop, Figma "Desktop web trends") */}
            {showAverages && isDesktop && (
            <View style={styles.statRow}>
              <TrendStatCard
                title="พลังงานเฉลี่ยต่อวัน"
                value={`${formatNumber(headlineAvg)} kcal`}
                body={headlineNote}
                style={isLgUp ? styles.statCardWide : styles.statCard}
              />
              <TrendStatCard
                title="วันที่มีการบันทึก"
                value={`${loggedDays.length} วัน`}
                body={statsBody}
                style={isLgUp ? styles.statCardWide : styles.statCard}
              />
              <TrendStatCard
                title="อยู่ในเป้า"
                value={withinGoalText}
                body={goal ? 'จากวันที่บันทึกครบวันแล้ว ไม่นับวันนี้' : 'ตั้งเป้าหมายในโปรไฟล์ก่อน'}
                style={isLgUp ? styles.statCardWide : styles.statCard}
              />
            </View>
            )}

            {/* Energy per day + macros: side by side on desktop, stacked on phones */}
            <View style={isDesktop ? styles.twoCol : undefined}>
            <Card style={[styles.chartCard, isDesktop && styles.twoColItem]}>
              <View style={styles.cardHeadRow}>
                <MetricHeading icon="stats-chart" title="พลังงานรายวัน" />
                {goal ? <Text style={styles.cardMeta}>{`เป้าหมาย ${formatNumber(goal)} kcal`}</Text> : null}
              </View>
              <TrendBarChart
                data={dailyBars}
                selectedDate={selectedMacroDate}
                onSelectDay={setSelectedMacroDate}
                goalValue={goal}
                goalLabel={goal ? `เป้า ${formatNumber(goal)}` : ''}
                axisUnit="kcal"
                title="พลังงานในแต่ละวัน"
                description="แท่งเส้นประคือวันนี้ที่ยังบันทึกไม่ครบวัน"
              />
              <Text style={styles.cardNote}>
                {`${rangeLabel} · เลือกแท่งเพื่อดูพลังงานและสารอาหารของวันนั้น ช่องว่างคือวันที่ไม่มีบันทึก`}
              </Text>
            </Card>

            {showAverages && !isDesktop && (
              <Text style={styles.dayStats}>
                {[`บันทึก ${loggedDays.length} วัน`, goal && `อยู่ในเป้า ${withinGoalText}`, headlineNote].filter(Boolean).join(' · ')}
              </Text>
            )}

            {/* One mini chart per macro, each against its own goal */}
            <Card style={[styles.chartCard, isDesktop && styles.twoColItem]}>
              <MetricHeading icon="nutrition" title="สารอาหารรายวัน" />
              <MacroGroupedChart
                data={macroData}
                goalKcal={goal}
                macroGoals={macroGoals}
                selectedDate={selectedDay?.date}
                onSelectDay={setSelectedMacroDate}
              />
              {selectedDay && (
                <Text style={styles.selectedDay}>
                  {`วันที่ ${shortDateFull(selectedDay.date)} · โปรตีน ${formatNumber(selectedDay.protein)} / คาร์บ ${formatNumber(
                    selectedDay.carbs
                  )} / ไขมัน ${formatNumber(selectedDay.fat)} กรัม`}
                </Text>
              )}
              <Text style={styles.cardNote}>
                ปริมาณเป็นกรัม ไม่ได้สัดส่วนพลังงาน{'\n'}
                {isDesktop ? 'ชี้ที่แท่งกราฟเพื่อดูตัวเลขของวันนั้น' : 'ดูตัวเลขรายวันได้จากการกดที่แท่งกราฟ'}
              </Text>
            </Card>
            </View>

            {/* Reminder */}
            {showAverages && (
              <Card style={styles.mintCard}>
                <View style={styles.reminderHead}>
                  <Ionicons name="leaf-outline" size={20} color={colors.primary} />
                  <Text style={styles.reminderTitle}>แต่ละวันไม่จำเป็นต้องเหมือนกัน</Text>
                </View>
                <Text style={styles.reminderBody}>
                  {`วันที่บันทึกก่อนหน้าเฉลี่ย ${formatNumber(prevAvgKcal)} kcal โดยนับเฉพาะวันที่มีข้อมูล วันที่ไม่มีรายการจะไม่ถูกนับ`}
                </Text>
              </Card>
            )}

            {/* Daily numbers table (desktop, Figma "ตัวเลขรายวัน") */}
            {isDesktop && (
              <Card style={styles.chartCard}>
                <View style={styles.cardHeadRow}>
                  <Text style={styles.cardTitle}>ตัวเลขรายวัน</Text>
                  {goal ? <Text style={styles.cardMeta}>{`เป้าหมายในโปรไฟล์ ${formatNumber(goal)} kcal`}</Text> : null}
                </View>
                <TrendDataTable rows={dayData} />
              </Card>
            )}

          </>
        )}

        {/* 4-week projection: log every day vs the last 14 days' pattern */}
        <WeightOutlookCard
          logsByDay={logsByDay}
          tdee={Number(profile?.tdee) || 0}
          goalKcal={goal || 0}
          weightKg={weightPoints.length ? weightPoints[weightPoints.length - 1].weight : Number(profile?.weightKg) || 0}
          stacked={!isSmUp}
          style={styles.weightCard}
        />

        </>
        )}
        {/* Weight + BMI: stacked on mobile/tablet, side by side on desktop */}
        <View style={isLgUp ? styles.twoCol : undefined}>
        <Card style={[styles.weightCard, isLgUp && styles.twoColItem]}>
          <MetricHeading icon="scale" title="น้ำหนัก" color={colors.skyDark} />
          <Text style={styles.cardSubtitle}>หน่วยเป็นกิโลกรัม (กก.) แสดงสูงสุด 14 ครั้งล่าสุด</Text>
          {weightPoints.length >= 2 ? (
            <View style={styles.chartWrap}>
              <WeightTrendChart points={weightPoints} />
            </View>
          ) : (
            <Text style={styles.cardNote}>บันทึกน้ำหนักอย่างน้อย 2 ครั้งเพื่อดูกราฟแนวโน้ม</Text>
          )}
          <View style={styles.weightInputRow}>
            <TextInput
              style={styles.weightInput}
              placeholder={`เช่น ${profile?.weightKg || 60} กก.`}
              placeholderTextColor={colors.inkFaint}
              keyboardType="decimal-pad"
              value={weightInput}
              onChangeText={(text) => {
                setWeightInput(text);
                if (weightError) setWeightError('');
              }}
              accessibilityLabel="น้ำหนักวันนี้ หน่วยกิโลกรัม"
            />
            <PrimaryButton title="บันทึก" icon="checkmark" onPress={saveWeight} loading={savingWeight} style={styles.weightButton} />
          </View>
          {!!weightError && (
            <Banner tone="error" message={weightError} style={styles.bannerSpacing} />
          )}
          {!!weightNotice && (
            <Banner
              tone="success"
              message={weightNotice}
              onDismiss={() => setWeightNotice('')}
              style={styles.bannerSpacing}
            />
          )}
        </Card>
        <Card style={[styles.weightCard, isLgUp && styles.twoColItem]}>
          <MetricHeading icon="body" title="ดัชนีมวลกาย (BMI)" color={colors.skyDark} />
          <Text style={styles.cardSubtitle}>
            คำนวณจากน้ำหนักที่บันทึกและส่วนสูงในโปรไฟล์ · แถบสีตามเกณฑ์ผู้ใหญ่เอเชีย (18.5, 23, 25, 30)
          </Text>
          {Number(profile?.age) < 18 ? (
            <Text style={styles.cardNote}>ผู้มีอายุต่ำกว่า 18 ปีต้องแปลผล BMI ด้วยเกณฑ์เฉพาะอายุและเพศ</Text>
          ) : bmiPoints.length >= 2 ? (
            <View style={styles.chartWrap}>
              <BmiTrendChart points={bmiPoints} />
            </View>
          ) : (
            <Text style={styles.cardNote}>บันทึกน้ำหนักอย่างน้อย 2 ครั้งเพื่อดูกราฟ BMI</Text>
          )}
          {bmiPoints.length > 0 && Number(profile?.age) >= 18 ? (
            <Text style={styles.cardNote}>
              BMI ล่าสุดประมาณ {bmiPoints[bmiPoints.length - 1].bmi.toFixed(1)} · เป็นค่าคัดกรอง ไม่ใช่การวินิจฉัย
            </Text>
          ) : null}
        </Card>
        </View>
      </ScreenScroll>
    </SafeAreaView>
  );
}
