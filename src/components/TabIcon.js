import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { animateTo, springs } from '../theme/motion';
import styles from '../style/NavigationStyles';

/** Tab bar icon that gives a small bounce when its tab opens. `raised` is the round scan button. */
export default function TabIcon({ name, color, size, focused, raised = false }) {
  const scale = useRef(new Animated.Value(1)).current;
  const wasFocused = useRef(focused);

  useEffect(() => {
    if (focused && !wasFocused.current) {
      scale.setValue(0.82);
      animateTo(scale, 1, springs.bouncy);
    }
    wasFocused.current = focused;
  }, [focused, scale]);

  return (
    <Animated.View style={[raised ? styles.scanButton : styles.tabIcon, { transform: [{ scale }] }]}>
      <Ionicons name={name} size={raised ? 26 : size} color={raised ? colors.white : color} />
    </Animated.View>
  );
}
