import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable, Modal, Platform, Switch } from 'react-native';
import { Text } from '../components/AppText';
import { TextInput } from '../components/AppTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { useProfile, useWeights } from '../data/useUserData';
import {
  EXERCISE_ERROR,
  EXERCISE_INTENSITIES,
  GOALS,
  WORK_ACTIVITY_LEVELS,
  buildProfileGoals,
  calculateAgeBasedMacroGoals,
  calculateBMI,
  calculateCalorieGoal,
  getBMIRecommendedGoal,
  getBMICategory,
  isValidExercise,
} from '../utils/calculations';
import { confirmAction } from '../utils/confirm';
import { numberError } from '../utils/profileValidation';
import Card from '../components/Card';
import PrimaryButton from '../components/PrimaryButton';
import Banner from '../components/Banner';
import ScreenHeader from '../components/ScreenHeader';
import ScreenScroll from '../components/ScreenScroll';
import GoalPresetButton from '../components/GoalPresetButton';
import BmiReferenceCard from '../components/BmiReferenceCard';
import ReminderSettingsCard from '../components/ReminderSettingsCard';
import styles from '../style/screens/ProfileScreenStyles';
import { darkModeAvailable, useDarkMode } from '../utils/colorScheme';
import useDeviceLayout from '../utils/useDeviceLayout';
import ReportScreen from './ReportScreen';

const formatSigned = (value) => `${value > 0 ? '+' : ''}${value}`;
// "เช่น งานออฟฟิศ/ขับรถ" -> "งานออฟฟิศ/ขับรถ"
const activityExample = (sublabel) => String(sublabel || '').replace(/^เช่น\s*/, '');

export default function ProfileScreen() {
  const { resetAllData, logout, user } = useApp();
  const { profile, updateProfile } = useProfile();
  const { logWeight } = useWeights();
  const { isDesktop: wide } = useDeviceLayout();
  const isDesktop = Platform.OS === 'web' && wide;
  const [displayName, setDisplayName] = useState(profile.displayName || user?.displayName || '');
  const [age, setAge] = useState(String(profile.age));
  const [weightKg, setWeightKg] = useState(String(profile.weightKg));
  const [workActivityLevel, setWorkActivityLevel] = useState(profile.workActivityLevel || '');
  const [exerciseDaysPerWeek, setExerciseDaysPerWeek] = useState(String(profile.exerciseDaysPerWeek ?? 0));
  const [exerciseMinutes, setExerciseMinutes] = useState(String(profile.exerciseMinutes ?? 30));
  const [exerciseIntensity, setExerciseIntensity] = useState(profile.exerciseIntensity || 'moderate');
  // null until the user picks one here; until then the saved goal is shown.
  const [pickedGoal, setPickedGoal] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [resetError, setResetError] = useState('');
  const [dark, toggleDark] = useDarkMode();
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName || user?.displayName || '');
  }, [profile.displayName, user?.displayName]);

  // A weigh-in saved on Trends changes the profile while this tab stays mounted;
  // without this, saving here would put the old weight back.
  useEffect(() => {
    setWeightKg(String(profile.weightKg));
  }, [profile.weightKg]);

  useEffect(() => {
    setAge(String(profile.age));
  }, [profile.age]);

  const ageChanged = age.trim() !== String(profile.age);
  // An older account may hold a fractional age; it only has to be corrected when edited.
  const ageError = ageChanged ? numberError(age, 'age') : '';
  // Everything on this page follows the typed age, so its effects show before saving.
  const ageValue = ageError ? Number(profile.age) : Number(age);
  const weightValue = Number(weightKg);
  const weightValid = /^\d+(?:\.\d+)?$/.test(weightKg.trim()) && weightValue >= 20 && weightValue <= 400;
  const exerciseDays = Number(exerciseDaysPerWeek);
  const exerciseDuration = Number(exerciseMinutes);
  const exerciseValid = isValidExercise(exerciseDaysPerWeek, exerciseMinutes);
  const bmi = calculateBMI(weightValid ? weightValue : profile.weightKg, profile.heightCm);
  const bmiCategory = ageValue >= 18 ? getBMICategory(bmi) : null;
  const recommendedGoal = getBMIRecommendedGoal(ageValue, bmi);
  const restrictLossGoal = bmiCategory?.key === 'low' || ageValue < 18;
  const availableGoals = useMemo(
    () => (restrictLossGoal ? GOALS.filter((item) => item.key !== 'lose') : GOALS),
    [restrictLossGoal]
  );
  // BMI only suggests a goal; it must never replace the one the user saved.
  const wantedGoal = pickedGoal || profile.goal;
  const selectedGoal = availableGoals.some((item) => item.key === wantedGoal) ? wantedGoal : recommendedGoal;
  // "lose" goes away under 18 or at a low BMI: say what it was replaced with.
  const goalNotice = wantedGoal === 'lose' && selectedGoal !== 'lose'
    ? `${ageValue < 18 ? 'อายุต่ำกว่า 18 ปี' : 'BMI ต่ำกว่าเกณฑ์'} ใช้เป้าหมายลดน้ำหนักไม่ได้ เลือก “${GOALS.find((item) => item.key === selectedGoal)?.label}” ให้แทน เปลี่ยนเป็นเป้าหมายอื่นในรายการได้`
    : '';

  // Live preview computed with the same helpers the app uses when saving,
  // so people can see how their choices change the daily targets.
  const { preview, previewError } = useMemo(() => {
    try {
      const result = buildProfileGoals({
        ...profile,
        age: ageValue,
        weightKg: weightValid ? weightValue : profile.weightKg,
        // Accounts from before the work-activity question keep the goals Home shows
        // until they answer it; '' would count as an unknown level.
        activityLevel: workActivityLevel || profile.activityLevel,
        workActivityLevel: workActivityLevel || undefined,
        exerciseDaysPerWeek: exerciseValid ? exerciseDays : 0,
        exerciseMinutes: exerciseValid ? exerciseDuration : 0,
        exerciseIntensity,
        goal: selectedGoal || 'maintain',
      });
      return { preview: result };
    } catch (error) {
      return { preview: null, previewError: error instanceof RangeError
        ? error.message : 'ไม่สามารถคำนวณเป้าหมายได้ กรุณาตรวจสอบข้อมูลโปรไฟล์' };
    }
  }, [profile, ageValue, weightValue, weightValid, workActivityLevel, exerciseDays, exerciseDuration, exerciseValid, exerciseIntensity, selectedGoal]);

  // One preset card per real GOALS option, each showing what that goal would
  // produce for the current body data + activity level.
  const presets = useMemo(() => {
    if (!preview) return [];
    return availableGoals.map((item) => {
      const kcal = calculateCalorieGoal({ tdee: preview.tdee, goalKey: item.key });
      return {
        key: item.key,
        label: item.label,
        kcal,
        macroGoals: calculateAgeBasedMacroGoals(kcal, {
          age: ageValue,
          weightKg: weightValid ? weightValue : profile.weightKg,
        }),
      };
    });
  }, [preview, ageValue, profile.weightKg, weightValid, weightValue, availableGoals]);

  const activeActivity = WORK_ACTIVITY_LEVELS.find((item) => item.key === workActivityLevel);
  const activeGoal = GOALS.find((item) => item.key === selectedGoal);
  const hasGoal = !!selectedGoal && !!preview;
  const clearSaved = () => {
    if (saved) setSaved(false);
  };

  const save = async () => {
    if (ageError || !weightValid || !exerciseValid || !workActivityLevel || !selectedGoal || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const profilePatch = {
        displayName: displayName.trim() || profile.displayName || user?.displayName || 'ผู้ใช้ CalTrack',
        age: ageValue,
        weightKg: weightValue,
        activityLevel: workActivityLevel,
        workActivityLevel,
        exerciseDaysPerWeek: exerciseDays,
        exerciseMinutes: exerciseDuration,
        exerciseIntensity,
        goal: selectedGoal,
      };
      if (Number(profile.weightKg) !== weightValue) {
        await logWeight(weightValue, undefined, { profilePatch });
      } else {
        await updateProfile(profilePatch);
      }
      // The saved goal is the choice now; an older pick must not come back with the next edit.
      setPickedGoal(null);
      setSaved(true);
    } catch (error) {
      setSaveError(error?.message || 'บันทึกเป้าหมายไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSaving(false);
    }
  };

  const confirmReset = () => {
    confirmAction({
      title: 'ล้างข้อมูลทั้งหมด?',
      message: 'ข้อมูลโปรไฟล์ บันทึกอาหาร และน้ำหนักทั้งหมดจะถูกลบ ไม่สามารถกู้คืนได้',
      confirmLabel: 'ล้างข้อมูล',
      onConfirm: async () => {
        setResetError('');
        try {
          await resetAllData();
        } catch (error) {
          setResetError(error?.message || 'ล้างข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        }
      },
    });
  };

  const confirmLogout = () => {
    confirmAction({
      title: 'ออกจากระบบ?',
      message: 'คุณจะต้องเข้าสู่ระบบอีกครั้งเพื่อดูข้อมูลของคุณ',
      confirmLabel: 'ออกจากระบบ',
      destructive: false,
      onConfirm: logout,
    });
  };

  const shownName = profile.displayName || user?.displayName || 'ผู้ใช้ CalTrack';

  const nameCard = (
    <>
      {/* Name */}
      <Card>
        <View style={styles.identityRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{shownName.slice(0, 1)}</Text>
          </View>
          <View style={styles.identityInfo}>
            <Text style={styles.identityName} numberOfLines={1}>{shownName}</Text>
            <Text style={styles.identityMeta} numberOfLines={1}>{user?.email || 'ยังไม่ได้เข้าสู่ระบบ'}</Text>
          </View>
        </View>
        <Text style={styles.fieldLabel}>ชื่อที่แสดง</Text>
        <TextInput
          editable={!saving}
          style={styles.nameInput}
          value={displayName}
          onChangeText={(text) => {
            setDisplayName(text);
            clearSaved();
          }}
          placeholder="ชื่อที่แสดง"
          placeholderTextColor={colors.inkFaint}
          accessibilityLabel="ชื่อที่แสดง"
          maxLength={40}
        />
      </Card>
    </>
  );

  const basicCard = (
    <>
      {/* Body metrics */}
      <Card style={styles.cardSpacing}>
        <Text style={styles.sectionTitle}>ข้อมูลพื้นฐาน</Text>
        <Text style={styles.sectionHint}>
          ใช้คำนวณอัตราการเผาผลาญพื้นฐาน (BMR) ยิ่งตรงกับความจริง เป้าหมายยิ่งแม่นยำ
        </Text>
        <View style={styles.row}><Text style={styles.label}>เพศ</Text><Text style={styles.value}>{profile.gender === 'male' ? 'ชาย' : 'หญิง'}</Text></View>
        <View style={styles.row}><Text style={styles.label}>ส่วนสูง</Text><Text style={styles.value}>{profile.heightCm} ซม.</Text></View>
        <View style={[styles.row, { flexDirection: 'column', alignItems: 'stretch' }]}>
          <Text style={styles.label}>อายุ (ปี)</Text>
          <TextInput
            editable={!saving}
            style={[styles.input, !!ageError && styles.inputError]}
            keyboardType="number-pad"
            value={age}
            onChangeText={(text) => {
              setAge(text);
              clearSaved();
            }}
            maxLength={5}
            accessibilityLabel="อายุ หน่วยปี"
          />
          <Text style={[styles.inputHint, !!ageError && styles.inputHintError]}>
            {ageError || (ageChanged && preview
              ? `เป้าหมายใหม่ ${preview.calorieGoal.toLocaleString('th-TH')} kcal/วัน กด “บันทึกเป้าหมาย” เพื่อใช้`
              : 'กรอกเป็นจำนวนเต็ม เช่น 25')}
          </Text>
          {ageChanged && !!goalNotice && <Banner tone="warning" message={goalNotice} style={styles.fieldNotice} />}
        </View>
        <View style={[styles.row, styles.rowLast, { flexDirection: 'column', alignItems: 'stretch' }]}>
          <Text style={styles.label}>น้ำหนักปัจจุบัน (กก.)</Text>
          <TextInput
            editable={!saving}
            style={[styles.input, !weightValid && styles.inputError]}
            keyboardType="decimal-pad"
            value={weightKg}
            onChangeText={(text) => {
              setWeightKg(text);
              clearSaved();
            }}
            accessibilityLabel="น้ำหนักปัจจุบัน หน่วยกิโลกรัม"
          />
          <Text style={[styles.inputHint, !weightValid && styles.inputHintError]}>
            {weightValid ? 'กรอกเป็นตัวเลข เช่น 62.5' : 'กรอกน้ำหนักระหว่าง 20–400 กก.'}
          </Text>
        </View>
      </Card>
    </>
  );

  const bmiCard = (
    <>
      {/* BMI screening */}
      <BmiReferenceCard
        bmi={bmi}
        category={bmiCategory}
        age={ageValue}
        heightCm={profile.heightCm}
        style={styles.cardSpacing}
      />
    </>
  );

  const workCard = (
    <>
      {/* Work and daily activity */}
      <Card style={styles.cardSpacing}>
        <Text style={styles.sectionTitle}>กิจกรรมจากงาน/ชีวิตประจำวัน</Text>
        <Text style={styles.sectionHint}>
          เลือกงานที่ใกล้เคียงกับกิจวัตรส่วนใหญ่ โดยไม่นับช่วงออกกำลังกาย
        </Text>
        {!profile.workActivityLevel ? (
          <Text style={styles.activityHint}>
            โปรไฟล์เดิมยังไม่ได้แยกกิจกรรมจากงานกับการออกกำลังกาย เลือกประเภทงานของคุณเพื่อคำนวณเป้าหมายใหม่
          </Text>
        ) : null}
        {WORK_ACTIVITY_LEVELS.map((activity, index) => {
          const active = workActivityLevel === activity.key;
          return (
            <Pressable
              key={activity.key}
              disabled={saving}
              onPress={() => {
                setWorkActivityLevel(activity.key);
                clearSaved();
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${activity.label} ${activity.sublabel}`}
              style={[styles.optionRow, index === WORK_ACTIVITY_LEVELS.length - 1 && styles.optionRowLast]}
            >
              {/* The concrete example ("งานออฟฟิศ/ขับรถ") is easier to recognise
                  than the abstract level, so it leads; the level becomes the subtitle. */}
              <View style={styles.optionTextWrap}>
                <Text style={styles.optionText}>{activityExample(activity.sublabel)}</Text>
                <Text style={styles.optionSub}>{activity.label}</Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]}>
                {active && <Ionicons name="checkmark" size={22} color={colors.primary} />}
              </View>
            </Pressable>
          );
        })}
      </Card>
    </>
  );

  const exerciseCard = (
    <>
      {/* Exercise activity */}
      <Card style={styles.cardSpacing}>
        <Text style={styles.sectionTitle}>การออกกำลังกาย</Text>
        <Text style={styles.sectionHint}>
          ใส่จำนวนวันที่ออกกำลังต่อสัปดาห์และเวลาโดยประมาณต่อครั้ง เพื่อนำไปประเมิน TDEE ร่วมกับกิจกรรมจากงาน
        </Text>
        <View style={styles.activityInputs}>
          <View style={styles.activityInputWrap}>
            <Text style={styles.fieldLabel}>วันต่อสัปดาห์ (0–7)</Text>
            <TextInput
              editable={!saving}
              style={[styles.input, !exerciseValid && styles.inputError]}
              value={exerciseDaysPerWeek}
              onChangeText={(text) => {
                setExerciseDaysPerWeek(text);
                clearSaved();
              }}
              keyboardType="number-pad"
              accessibilityLabel="จำนวนวันที่ออกกำลังกายต่อสัปดาห์"
            />
          </View>
          <View style={styles.activityInputWrap}>
            <Text style={styles.fieldLabel}>นาทีต่อครั้ง (0–300)</Text>
            <TextInput
              editable={!saving}
              style={[styles.input, !exerciseValid && styles.inputError]}
              value={exerciseMinutes}
              onChangeText={(text) => {
                setExerciseMinutes(text);
                clearSaved();
              }}
              keyboardType="number-pad"
              accessibilityLabel="ระยะเวลาออกกำลังกายต่อครั้ง หน่วยนาที"
            />
          </View>
        </View>
        {!exerciseValid && (
          <Text style={styles.inputHintError}>{EXERCISE_ERROR}</Text>
        )}
        <Text style={styles.fieldLabel}>ความชอบในการออกกำลังกาย</Text>
        {EXERCISE_INTENSITIES.map((intensity, index) => {
          const active = exerciseIntensity === intensity.key;
          return (
            <Pressable
              key={intensity.key}
              disabled={saving}
              onPress={() => {
                setExerciseIntensity(intensity.key);
                clearSaved();
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${intensity.label} ${intensity.sublabel}`}
              style={[styles.optionRow, index === EXERCISE_INTENSITIES.length - 1 && styles.optionRowLast]}
            >
              <View style={styles.optionTextWrap}>
                <Text style={styles.optionText}>{intensity.label}</Text>
                <Text style={styles.optionSub}>{intensity.sublabel}</Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]}>
                {active && <Ionicons name="checkmark" size={22} color={colors.primary} />}
              </View>
            </Pressable>
          );
        })}
        <Text style={styles.activityHint}>การใช้พลังงานเป็นค่าประมาณจากน้ำหนัก ความหนัก(ความชอบในการออกกำลังกาย) และเวลาที่กรอก</Text>
      </Card>
    </>
  );

  const weightGoalCard = (
    <>
      {/* Weight-goal direction */}
      <Card style={styles.cardSpacing}>
        <Text style={styles.sectionTitle}>เป้าหมายน้ำหนัก</Text>
        <Text style={styles.sectionHint}>
          ระบบแนะนำเป้าหมายจาก BMI แต่ใช้ค่าที่คุณเลือกเสมอ · BMI เป็นเพียงเกณฑ์คัดกรอง
        </Text>
        <Banner tone="warning" message={goalNotice} style={styles.fieldNotice} />
        {availableGoals.map((item, index) => {
          const active = selectedGoal === item.key;
          return (
            <Pressable
              key={item.key}
              disabled={saving}
              onPress={() => {
                setPickedGoal(item.key);
                clearSaved();
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.label}
              style={[styles.optionRow, index === availableGoals.length - 1 && styles.optionRowLast]}
            >
              <View style={styles.optionTextWrap}>
                <Text style={styles.optionText}>{item.label}</Text>
                <Text style={styles.optionSub}>
                  {preview
                    ? `ปรับพลังงาน ${formatSigned(calculateCalorieGoal({ tdee: preview.tdee, goalKey: item.key }) - preview.tdee)} kcal/วัน`
                    : 'ตรวจสอบข้อมูลเพื่อคำนวณเป้าหมาย'}
                  {item.key === recommendedGoal && preview ? ' · แนะนำตาม BMI' : ''}
                </Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]}>
                {active && <Ionicons name="checkmark" size={22} color={colors.primary} />}
              </View>
            </Pressable>
          );
        })}
      </Card>
    </>
  );

  const nutritionCard = (
    <>
      {/* Nutrition goal */}
      <Card style={styles.cardSpacing}>
        <Text style={styles.sectionTitle}>เป้าหมายโภชนาการ</Text>

        {hasGoal ? (
          <View style={styles.goalSummary}>
            <Text style={styles.goalMacroRow}>
              โปรตีน {preview.macroGoals.protein} / คาร์บ {preview.macroGoals.carbs} / ไขมัน {preview.macroGoals.fat} กรัม
            </Text>
            <Text style={styles.goalNote}>
              โปรตีนคำนวณจากน้ำหนัก × ค่าอ้างอิงตามวัย (ผู้ใหญ่ 19 ปีขึ้นไปใช้ 0.8 กรัม/กก./วัน) แล้วแบ่งพลังงานที่เหลือเป็นคาร์บ 60% และไขมัน 40% เป็นค่าอ้างอิงทั่วไป ไม่ใช่เป้าหมายเฉพาะสำหรับเพิ่มกล้ามเนื้อหรือรักษาโรค
            </Text>
            {ageValue < 18 ? (
              <Text style={styles.goalNote}>อายุต่ำกว่า 18 ปี สูตรพลังงานในแอปเป็นเพียงค่าประมาณ ควรปรึกษาแพทย์หรือนักกำหนดอาหารก่อนใช้เป้าหมาย</Text>
            ) : null}
            <Text style={styles.goalNote}>
              BMR ประมาณ {preview.bmr.toLocaleString('th-TH')} kcal · พลังงานที่ใช้ต่อวัน (TDEE) ประมาณ {preview.tdee.toLocaleString('th-TH')} kcal
              {` · เป้าหมาย "${activeGoal.label}" ปรับพลังงาน ${formatSigned(preview.calorieGoal - preview.tdee)} kcal`}
            </Text>
          </View>
        ) : (
          <View style={styles.placeholderCard}>
            <Ionicons name="leaf-outline" size={24} color={colors.primary} style={styles.placeholderIcon} />
            <View style={styles.placeholderTextWrap}>
              <Text style={styles.placeholderTitle}>ยังไม่ได้ตั้งเป้าหมาย</Text>
              <Text style={styles.placeholderBody}>
                {previewError || 'เลือกเป้าหมายเพื่อดูพลังงานและสารอาหารต่อวัน'}
              </Text>
            </View>
          </View>
        )}

        {!saved && hasGoal && (
          <Text style={styles.previewHint}>
            * ตัวเลขด้านบนเป็นการพรีวิว กด “บันทึกเป้าหมาย” เพื่อใช้ค่านี้จริง
          </Text>
        )}

        <Text style={styles.legend}>เลือกเป้าหมายตัวอย่าง</Text>
        <View style={styles.presetGrid} accessibilityRole="radiogroup" accessibilityLabel="เลือกเป้าหมายตัวอย่าง">
          {presets.map((item) => {
            const active = selectedGoal === item.key;
            return (
              <GoalPresetButton
                key={item.key}
                style={styles.presetItem}
                kcal={item.kcal}
                protein={item.macroGoals.protein}
                carbs={item.macroGoals.carbs}
                fat={item.macroGoals.fat}
                active={active}
                onPress={() => {
                  if (saving) return;
                  setPickedGoal(item.key);
                  clearSaved();
                }}
                accessibilityLabel={`${item.label} ${item.kcal} kcal ต่อวัน`}
                accessibilityHint="แตะเพื่อเลือกเป้าหมายนี้"
              />
            );
          })}
        </View>

        <View style={styles.actionRow}>
          <PrimaryButton
            title="บันทึกเป้าหมาย"
            onPress={save}
            loading={saving}
            disabled={saving || !!ageError || !weightValid || !exerciseValid || !workActivityLevel || !selectedGoal}
            accessibilityHint="บันทึกชื่อ อายุ น้ำหนัก กิจกรรมจากงาน การออกกำลังกาย และเป้าหมายที่เลือกไว้"
            style={styles.actionBtn}
          />
        </View>

        {!!saveError && (
          <View style={styles.savedWrap}>
            <Banner tone="error" message={saveError} onDismiss={() => setSaveError('')} />
          </View>
        )}

        {saved && (
          <View style={styles.savedWrap}>
            <Banner
              tone="success"
              message="บันทึกเป้าหมายแล้ว"
              onDismiss={() => setSaved(false)}
            />
          </View>
        )}

        {!!activeActivity && (
          <Text style={styles.activityHint}>
            กิจกรรมจากงาน: {activeActivity.label}
          </Text>
        )}
      </Card>
    </>
  );

  const reminderCard = (
    <>
      {/* Reminders */}
      <ReminderSettingsCard style={styles.cardSpacing} />
      {darkModeAvailable && (
        <Card style={styles.cardSpacing}>
          <View style={[styles.row, styles.rowLast]}>
            <Text style={styles.label}>โหมดมืด</Text>
            <Switch
              value={dark}
              onValueChange={toggleDark}
              trackColor={{ false: colors.handle, true: colors.primary }}
              thumbColor="#FFFFFF"
              accessibilityLabel="โหมดมืด" />
          </View>
        </Card>
      )}
    </>
  );

  const supportCard = (
    <>
      {/* Support */}
      <Card style={styles.cardSpacing}>
        <Text style={styles.sectionTitle}>ช่วยเหลือและสนับสนุน</Text>
        <Pressable
          onPress={() => setShowReport(true)}
          accessibilityRole="button"
          accessibilityLabel="รายงานปัญหา หรือแจ้งข้อเสนอแนะ"
          style={styles.supportRow}
        >
          <View style={styles.supportLeft}>
            <Ionicons name="help-buoy-outline" size={20} color={colors.primary} style={{ marginRight: 10 }} />
            <Text style={styles.supportText}>รายงานปัญหา / แจ้งข้อเสนอแนะ</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} />
        </Pressable>
      </Card>
    </>
  );

  const footerActions = (
    <View style={styles.footerActions}>
      <PrimaryButton
        title="ออกจากระบบ"
        variant="outline"
        icon="log-out-outline"
        onPress={confirmLogout}
          disabled={saving}
        accessibilityHint="ออกจากระบบและลบข้อมูลที่เก็บไว้บนอุปกรณ์นี้"
        style={styles.footerBtn}
      />
      <Pressable
        onPress={confirmReset}
          disabled={saving}
        accessibilityRole="button"
        accessibilityLabel="ล้างข้อมูลทั้งหมด"
        accessibilityHint="ล้างโปรไฟล์ บันทึกอาหาร และน้ำหนักทั้งหมดอย่างถาวร"
        style={({ pressed }) => [styles.resetBtn, pressed && styles.resetBtnPressed]}
      >
        <Text style={styles.resetText}>ล้างข้อมูลทั้งหมด</Text>
      </Pressable>
      {!!resetError && <Banner tone="error" message={resetError} onDismiss={() => setResetError('')} />}
      <Text style={styles.footerHint}>
        การล้างข้อมูลจะลบโปรไฟล์ บันทึกอาหาร และน้ำหนักทั้งหมดอย่างถาวร
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenScroll title="โปรไฟล์และเป้าหมาย"
        contentContainerStyle={[styles.content, isDesktop && styles.contentDesktop]}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader
          title="โปรไฟล์และเป้าหมาย"
          subtitle="ตั้งเป้าให้เหมาะกับคุณ ไม่มีค่าที่ถูกต้องเพียงค่าเดียว"
        />

        {isDesktop ? (
          // Desktop: who you are on the left, goal settings on the right.
          <View style={styles.columns}>
            <View style={styles.column}>
              {nameCard}
              {basicCard}
              {bmiCard}
              {reminderCard}
              {supportCard}
              {footerActions}
            </View>
            <View style={[styles.column, styles.columnRight]}>
              {workCard}
              {exerciseCard}
              {weightGoalCard}
              {nutritionCard}
            </View>
          </View>
        ) : (
          <>
            {nameCard}
            {basicCard}
            {bmiCard}
            {workCard}
            {exerciseCard}
            {weightGoalCard}
            {nutritionCard}
            {reminderCard}
            {supportCard}
            {footerActions}
          </>
        )}
      </ScreenScroll>

      <Modal visible={showReport} animationType="slide" onRequestClose={() => setShowReport(false)}>
        <ReportScreen onClose={() => setShowReport(false)} />
      </Modal>
    </SafeAreaView>
  );
}
