import React from 'react';
import { ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import BottomSheet from './BottomSheet';
import PrimaryButton from './PrimaryButton';
import { colors } from '../theme/colors';
import styles from '../style/components/ChatConsentSheetStyles';

// Who receives the data, by the ids in server/chat.js.
const RECEIVERS = {
  gemini: 'Google (Gemini)',
  groq: 'Groq',
  openai: 'OpenAI',
  openrouter: 'OpenRouter และผู้ให้บริการโมเดลที่ OpenRouter เลือกใช้',
  cloudflare: 'Cloudflare',
};

// What the provider's own pages said on 29 Dec 2026, links in docs/chat-providers.md.
const KEEPS = {
  gemini: 'Google อาจให้คนอ่านข้อความและนำไปพัฒนาบริการเมื่อใช้แบบฟรี',
  cloudflare: 'Cloudflare ระบุว่าไม่เก็บข้อความหลังตอบเสร็จ และไม่นำไปฝึก AI',
  groq: 'Groq ระบุว่าไม่นำข้อความไปฝึก AI แต่อาจเก็บไว้ไม่เกิน 30 วันเพื่อตรวจปัญหาหรือการใช้งานผิดกติกา',
};

function Point({ icon, children }) {
  return (
    <View style={styles.point}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={styles.text}>{children}</Text>
    </View>
  );
}

/**
 * Asks once per account and provider whether the AI may read the chosen day's food log.
 * onAnswer(true | false); closing the sheet decides nothing.
 */
export default function ChatConsentSheet({ visible, provider, saving, error, onAnswer, onClose }) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>ให้ AI อ่านบันทึกของวันที่เลือกไหม?</Text>
        <Text style={styles.text}>
          {`ถ้าอนุญาต เมื่อคุณถามเรื่องที่กินหรือเป้าหมาย แชตจะส่งบันทึกของวันที่เลือกไปให้ ${RECEIVERS[provider]} เพื่อช่วยตอบ คำถามทั่วไปจะไม่ส่งบันทึก`}
        </Text>
        <Point icon="restaurant-outline">
          ส่ง: ชื่ออาหาร มื้อ พลังงาน โปรตีน คาร์บ ไขมัน เป้าหมายของคุณ และข้อกำหนดว่าควรเลี่ยงคำแนะนำลดน้ำหนักหรือไม่
        </Point>
        <Point icon="shield-checkmark-outline">ไม่ส่ง: ชื่อ อีเมล รหัสบัญชี อายุ น้ำหนัก และรูปภาพ</Point>
        <Point icon="eye-outline">
          {`${KEEPS[provider] || 'ผู้ให้บริการจะเก็บและใช้ข้อความตามนโยบายของตนเอง'} อย่าใส่ข้อมูลส่วนตัวในชื่ออาหารหรือคำถาม`}
        </Point>
        <Text style={styles.text}>ไม่อนุญาตก็ยังดูสรุปและกราฟได้ และเปลี่ยนใจได้ทุกเมื่อที่ด้านบนของแชต</Text>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={styles.actions}>
          <PrimaryButton title="ไม่อนุญาต" variant="outline" disabled={saving} onPress={() => onAnswer(false)} style={styles.action} />
          <PrimaryButton title="อนุญาต" loading={saving} onPress={() => onAnswer(true)} style={styles.action} />
        </View>
      </ScrollView>
    </BottomSheet>
  );
}
