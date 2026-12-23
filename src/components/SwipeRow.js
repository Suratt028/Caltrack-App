import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { colors } from '../theme/colors';
import { animateTo, springs } from '../theme/motion';
import { hapticSnap } from '../utils/haptics';
import styles, { ACTION_WIDTH } from '../style/components/SwipeRowStyles';

// Only one row stays open at a time, as in iOS lists.
let closeOpenRow = null;

/**
 * List row that slides left to show one destructive action. The same action must
 * also be reachable without swiping (a button, a sheet or an accessibility action).
 */
export default function SwipeRow({ actionLabel, accessibilityLabel, onAction, children }) {
  const x = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  const isOpen = useRef(false);

  const settle = useRef((next) => {
    if (next !== isOpen.current) hapticSnap();
    if (next && closeOpenRow && closeOpenRow !== close.current) closeOpenRow();
    isOpen.current = next;
    setOpen(next);
    if (next) closeOpenRow = close.current;
    else if (closeOpenRow === close.current) closeOpenRow = null;
    animateTo(x, next ? -ACTION_WIDTH : 0, springs.sheet);
  }).current;
  const close = useRef(() => settle(false));

  useEffect(() => () => {
    if (closeOpenRow === close.current) closeOpenRow = null;
  }, []);

  const pan = useRef(
    PanResponder.create({
      // Clearly sideways only, so the page still scrolls under the finger.
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5 && (g.dx < 0 || isOpen.current),
      onPanResponderMove: (_, g) => {
        const next = (isOpen.current ? -ACTION_WIDTH : 0) + g.dx;
        // Past the button the row follows more slowly, like a rubber band.
        x.setValue(next > 0 ? next / 6 : next < -ACTION_WIDTH ? -ACTION_WIDTH + (next + ACTION_WIDTH) / 4 : next);
      },
      onPanResponderRelease: (_, g) => {
        const end = (isOpen.current ? -ACTION_WIDTH : 0) + g.dx;
        settle(g.vx < -0.3 || (g.vx < 0.3 && end < -ACTION_WIDTH / 2));
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => settle(false),
    })
  ).current;

  return (
    <View style={styles.clip}>
      <View style={styles.actions} aria-hidden={!open}>
        <Pressable
          onPress={() => {
            settle(false);
            onAction();
          }}
          focusable={open}
          disabled={!open}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
        >
          <Ionicons name="trash-outline" size={20} color={colors.white} />
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      </View>
      <Animated.View style={[styles.row, { transform: [{ translateX: x }] }]} {...pan.panHandlers}>
        {children}
        {open && <Pressable style={styles.closer} onPress={() => settle(false)} accessibilityLabel="ปิดปุ่มลบ" accessibilityRole="button" />}
      </Animated.View>
    </View>
  );
}
