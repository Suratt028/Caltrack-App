import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { Text } from './AppText';
import PressableScale from './PressableScale';
import { useTween } from '../theme/motion';
import { colors } from '../theme/colors';
import styles from '../style/components/AuthPreviewCardStyles';

// Made-up day, labelled "ข้อมูลจำลอง" on the card. 60 g, 151 g and 44 g add up to 1,240 kcal.
const SAMPLE = {
  kcal: 1240,
  goal: 1800,
  macros: [
    { label: 'โปรตีน', grams: 60, color: colors.protein },
    { label: 'คาร์บ', grams: 151, color: colors.carbs },
    { label: 'ไขมัน', grams: 44, color: colors.fat },
  ],
};

const RING = 68;
const STROKE = 8;
const RADIUS = (RING - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/** Sign-in page: what the app shows for a day, with the no-account scan and demo. */
export default function AuthPreviewCard({ title, body, large = false, onTryScan, onOpenDemo, onLayout }) {
  const filled = useTween(SAMPLE.kcal / SAMPLE.goal);

  return (
    <View style={[styles.panel, large && styles.panelLarge]} onLayout={onLayout}>
      <View style={styles.badge}>
        <Ionicons name="sparkles" size={12} color={colors.turmericDark} />
        <Text style={styles.badgeText}>ลองก่อน ไม่ต้องสมัคร</Text>
      </View>
      <Text style={[styles.title, large && styles.titleLarge]}>{title}</Text>
      <Text style={styles.body}>{body}</Text>

      <View
        style={styles.sample}
        accessible
        accessibilityLabel="ตัวอย่างภาพรวมวันนี้ ข้อมูลจำลอง 1,240 จากเป้าหมาย 1,800 กิโลแคลอรี โปรตีน 60 คาร์บ 151 ไขมัน 44 กรัม"
      >
        <View style={styles.sampleHead}>
          <Ionicons name="today-outline" size={18} color={colors.primary} />
          <Text style={styles.sampleTitle}>ภาพรวมวันนี้</Text>
          <Text style={styles.sampleTag}>ข้อมูลจำลอง</Text>
        </View>
        <View style={styles.energy}>
          <View style={styles.ring}>
            <Svg width={RING} height={RING}>
              <Circle cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={colors.surfaceMuted} strokeWidth={STROKE} fill="none" />
              <Circle
                cx={RING / 2}
                cy={RING / 2}
                r={RADIUS}
                stroke={colors.primary}
                strokeWidth={STROKE}
                strokeLinecap="round"
                strokeDasharray={[LENGTH, LENGTH]}
                strokeDashoffset={LENGTH * (1 - filled)}
                fill="none"
                transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
              />
            </Svg>
            <View style={styles.ringIcon}>
              <Ionicons name="restaurant-outline" size={20} color={colors.primary} />
            </View>
          </View>
          <View style={styles.energyText}>
            <Text style={styles.kcal}>{SAMPLE.kcal.toLocaleString('th-TH')} กิโลแคลอรี</Text>
            <Text style={styles.goal}>จากเป้าหมาย {SAMPLE.goal.toLocaleString('th-TH')} กิโลแคลอรี</Text>
          </View>
        </View>
        <View style={styles.macros}>
          {SAMPLE.macros.map((macro) => (
            <View key={macro.label} style={styles.macro}>
              <View style={styles.macroHead}>
                <View style={[styles.dot, { backgroundColor: macro.color }]} />
                <Text style={styles.macroLabel}>{macro.label}</Text>
              </View>
              <Text style={styles.macroValue}>{macro.grams} กรัม</Text>
            </View>
          ))}
        </View>
      </View>

      <PressableScale
        onPress={onTryScan}
        accessibilityRole="button"
        accessibilityLabel="ทดลองสแกนอาหารก่อนสมัคร"
        accessibilityHint="ถ่ายหรือเลือกรูปอาหาร 1 จาน แล้วดูแคลอรี่ ไม่ต้องมีบัญชี"
        style={styles.scanButton}
      >
        <Ionicons name="scan-outline" size={20} color={colors.primaryDark} />
        <Text style={styles.scanText}>ทดลองสแกนอาหาร</Text>
      </PressableScale>
      <PressableScale
        onPress={onOpenDemo}
        accessibilityRole="button"
        accessibilityHint="เปิดแอปด้วยข้อมูลตัวอย่าง โดยไม่ต้องมีบัญชี"
        style={styles.demoButton}
      >
        <Text style={styles.demoText}>ดูตัวอย่างด้วยข้อมูลจำลอง</Text>
      </PressableScale>
    </View>
  );
}
