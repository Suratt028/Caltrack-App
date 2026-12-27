import React from 'react';
import { View } from 'react-native';
import { Text } from './AppText';
import Svg, { Circle } from 'react-native-svg';
import { useTween } from '../theme/motion';
import { colors, typography } from '../theme/colors';
import styles from '../style/components/CalorieRingStyles';

// A ring that fills as the day's calories are logged.
// Green while there is room left, still green, with gold text, once the goal is passed.
// consumed/goal are in kcal. size/strokeWidth are in dp.
export default function CalorieRing({ consumed, goal, size = 220, strokeWidth = 18 }) {
  const safeConsumed = Math.max(Number(consumed) || 0, 0);
  const safeGoal = Number(goal) > 0 ? Number(goal) : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = safeGoal > 0 ? safeConsumed / safeGoal : 0;
  const pct = Math.min(ratio, 1);
  const remaining = Math.max(safeGoal - safeConsumed, 0);
  const over = Math.max(safeConsumed - safeGoal, 0);
  const isOver = safeGoal > 0 && safeConsumed > safeGoal;

  // The ring always reads as progress in brand green — over-goal is never
  // signalled with alarm red (design keeps feedback supportive, not blaming).
  const ringColor = colors.primary;

  // The ring fills and the number counts up together.
  const shownPct = useTween(pct);
  const shownNumber = useTween(isOver ? over : remaining);

  return (
    <View
      style={[styles.wrap, { width: size, height: size }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ text: `${Math.round(ratio * 100)}% ของเป้าหมาย` }}
      accessibilityLabel={
        isOver
          ? `กินไป ${Math.round(safeConsumed)} แคลอรี่ เกินเป้าหมาย ${Math.round(over)} แคลอรี่`
          : `กินไป ${Math.round(safeConsumed)} แคลอรี่ จากเป้าหมาย ${Math.round(safeGoal)} แคลอรี่ เหลือ ${Math.round(remaining)} แคลอรี่`
      }
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.mint}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringColor}
          opacity={shownPct > 0 ? 1 : 0}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={[circumference, circumference]}
          strokeDashoffset={circumference * (1 - shownPct)}
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[styles.centerLabel, { pointerEvents: 'none' }]}>
        <Text style={[styles.unit, { color: isOver ? colors.carbStrong : colors.primary }]}>
          {`${Math.round(ratio * 100)}% ของเป้า`}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[typography.stat, styles.value, size <= 168 && styles.smallValue]}>{Math.round(shownNumber).toLocaleString('th-TH')}</Text>
        <Text style={[styles.caption, isOver && styles.captionOver]}>
          {isOver ? 'เกินเป้า (kcal)' : 'คงเหลือ (kcal)'}
        </Text>
      </View>
    </View>
  );
}
