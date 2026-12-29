import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from './AppText';
import { TextInput } from './AppTextInput';
import Banner from './Banner';
import Card from './Card';
import PrimaryButton from './PrimaryButton';
import { GOALS } from '../utils/calculations';
import { BODY_CHECK_DAYS, bodyCheckError, goalMoveReason } from '../utils/bodyCheck';
import { dayKeyDate } from '../utils/logDate';
import { numberError } from '../utils/profileValidation';
import { thaiDate } from '../utils/thaiDate';
import styles from '../style/components/BodyCheckFormStyles';

const FIELDS = [
  { key: 'weightKg', label: 'น้ำหนัก (กก.)', spoken: 'น้ำหนัก หน่วยกิโลกรัม' },
  { key: 'heightCm', label: 'ส่วนสูง (ซม.)', spoken: 'ส่วนสูง หน่วยเซนติเมตร' },
];
const goalLabel = (key) => GOALS.find((item) => item.key === key)?.label || '-';
const amount = (value) => (Number(value) > 0 ? Math.round(value).toLocaleString('th-TH') : '-');

function Result({ result: { before, after, moveReason }, onDone }) {
  const rows = [
    ['พลังงาน', 'kcal', before.calorieGoal, after.calorieGoal],
    ['โปรตีน', 'กรัม', before.macroGoals?.protein, after.macroGoals?.protein],
    ['คาร์บ', 'กรัม', before.macroGoals?.carbs, after.macroGoals?.carbs],
    ['ไขมัน', 'กรัม', before.macroGoals?.fat, after.macroGoals?.fat],
  ];
  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>เป้าหมายต่อวันของคุณเปลี่ยนแล้ว</Text>
      <Text style={styles.subtitle}>คำนวณใหม่จากน้ำหนักและส่วนสูงที่เพิ่งบันทึก</Text>
      {moveReason ? (
        <Banner
          tone="warning"
          style={styles.banner}
          message={`${moveReason} ใช้เป้าหมาย “${goalLabel(before.goal)}” ไม่ได้ จึงเปลี่ยนเป็น “${goalLabel(after.goal)}” เปลี่ยนเป็นเป้าหมายอื่นได้ในหน้าโปรไฟล์`}
        />
      ) : null}
      <Card style={styles.goals}>
        {rows.map(([label, unit, from, to]) => (
          <View key={label} style={styles.goalRow} accessible
            accessibilityLabel={`${label} จาก ${amount(from)} เป็น ${amount(to)} ${unit}`}>
            <Text style={styles.goalLabel}>{label}</Text>
            <Text style={styles.goalBefore}>{amount(from)} →</Text>
            <Text style={styles.goalAfter}>{amount(to)} {unit}</Text>
          </View>
        ))}
      </Card>
      <PrimaryButton title="ไปหน้าหลัก" onPress={onDone} />
    </>
  );
}

/**
 * Takes the place of Home until it is saved, so there is nothing to close or tap away.
 * `check` comes from useBodyCheck.
 */
export default function BodyCheckForm({ check }) {
  const { step, profile, error, result, save, close } = check;
  const [typed, setTyped] = useState(() => ({
    weightKg: String(profile.weightKg), heightCm: String(profile.heightCm),
  }));
  const saving = step === 'saving';
  const problem = bodyCheckError(profile, typed);
  const fieldErrors = Object.fromEntries(FIELDS.map(({ key }) => [key, numberError(typed[key], key)]));
  const body = { weightKg: Number(typed.weightKg), heightCm: Number(typed.heightCm) };
  // Shown before saving too, so a typing mistake can be caught.
  const moveReason = problem ? '' : goalMoveReason(profile, body);
  const lastDate = dayKeyDate(profile.bodyCheckedOn);
  const submit = () => { if (!problem && !saving) save(body); };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === 'done' ? <Result result={result} onDone={close} /> : (
            <>
              <Text accessibilityRole="header" style={styles.title}>ยืนยันน้ำหนักและส่วนสูง</Text>
              <Text style={styles.subtitle}>
                {`ถามทุก ${BODY_CHECK_DAYS} วัน เพราะเป้าหมายพลังงานและสารอาหารคำนวณจากสองค่านี้ ถ้าไม่เปลี่ยน กดยืนยันได้เลย`}
              </Text>
              <Text style={styles.last}>
                {lastDate ? `ยืนยันล่าสุด ${thaiDate(lastDate)}` : 'ยังไม่เคยยืนยันทั้งสองค่า ด้านล่างคือค่าที่บันทึกไว้'}
              </Text>

              {FIELDS.map(({ key, label, spoken }) => (
                <View key={key} style={styles.field}>
                  <Text style={styles.label}>{label}</Text>
                  <TextInput
                    style={[styles.input, !!fieldErrors[key] && styles.inputError]}
                    value={typed[key]}
                    editable={!saving}
                    onChangeText={(text) => setTyped((current) => ({ ...current, [key]: text }))}
                    onSubmitEditing={submit}
                    keyboardType="decimal-pad"
                    maxLength={6}
                    accessibilityLabel={spoken}
                  />
                  {fieldErrors[key] ? <Text style={styles.fieldError}>{fieldErrors[key]}</Text> : null}
                </View>
              ))}
              {problem && !fieldErrors.weightKg && !fieldErrors.heightCm
                ? <Text style={styles.fieldError}>{problem}</Text> : null}

              {moveReason ? (
                <Banner tone="warning" style={styles.banner}
                  message={`${moveReason} ใช้เป้าหมาย “${goalLabel(profile.goal)}” ไม่ได้ เมื่อยืนยันแล้วเป้าหมายจะเปลี่ยนเป็น “${goalLabel('maintain')}”`} />
              ) : null}
              {error ? (
                <Banner tone="error" style={styles.banner} message={`ยังไม่ได้บันทึก: ${error} ค่าที่กรอกยังอยู่`} />
              ) : null}

              <PrimaryButton title={error ? 'ลองบันทึกอีกครั้ง' : 'ยืนยัน'} onPress={submit} loading={saving} disabled={!!problem} />
              {/* Only when saving fails, so a server problem never locks anyone out. */}
              {error && !saving ? (
                <PrimaryButton title="เข้าหน้าหลักก่อน" variant="outline" onPress={close} style={styles.later}
                  accessibilityHint="ยังไม่บันทึก และจะถามอีกครั้งเมื่อเปิดหน้าหลักครั้งหน้า" />
              ) : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
