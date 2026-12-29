import React, { useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { animateTo, springs } from '../theme/motion';
import styles from '../style/components/BottomSheetStyles';

const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 0.8;

/** iOS-style sheet: springs up, dims the page, and closes by dragging the handle or tapping outside. */
export default function BottomSheet({ visible, onClose, children }) {
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets(); // the sheet's last button stays above the home indicator
  const [mounted, setMounted] = useState(visible);
  const offset = useRef(new Animated.Value(height)).current;
  const latest = useRef({ onClose });
  latest.current = { onClose };

  useEffect(() => {
    if (visible) {
      setMounted(true);
      offset.setValue(height);
      animateTo(offset, 0, springs.sheet);
    } else {
      animateTo(offset, height, springs.sheet, ({ finished }) => finished && setMounted(false));
    }
    // Only opening and closing should move the sheet, not a window resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => g.dy > 4,
      onPanResponderMove: (_, g) => offset.setValue(g.dy > 0 ? g.dy : g.dy / 8),
      onPanResponderRelease: (_, g) => {
        if (g.dy > DISMISS_DISTANCE || g.vy > DISMISS_VELOCITY) latest.current.onClose();
        else animateTo(offset, 0, springs.sheet);
      },
      onPanResponderTerminate: () => animateTo(offset, 0, springs.sheet),
    })
  ).current;

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View
        style={[
          styles.backdrop,
          { opacity: offset.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' }) },
        ]}
      >
        <Pressable style={styles.backdropPress} onPress={onClose} accessibilityLabel="ปิด" accessibilityRole="button" />
      </Animated.View>
      {/* Keeps fields in the sheet above the phone keyboard. */}
      <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap} pointerEvents="box-none">
        <Animated.View style={[styles.sheet, { paddingBottom: bottom, transform: [{ translateY: offset }] }]} accessibilityViewIsModal>
          <View style={styles.grabber} {...pan.panHandlers}>
            <View style={styles.handle} />
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
