import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, View } from 'react-native';
import { Text } from './AppText';
import { animateTo, springs } from '../theme/motion';
import { setConfirmPresenter } from '../utils/confirm';
import styles from '../style/components/AlertHostStyles';

/** iOS-style alert for web, where React Native's Alert does nothing. Mounted once in App.js. */
export default function AlertHost() {
  const [request, setRequest] = useState(null);
  const shown = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setConfirmPresenter(setRequest);
    return () => setConfirmPresenter(null);
  }, []);

  useEffect(() => {
    if (!request) return;
    shown.setValue(0);
    animateTo(shown, 1, springs.snappy);
  }, [request, shown]);

  if (!request) return null;
  const answer = (callback) => {
    setRequest(null);
    callback?.();
  };
  const cancel = () => answer(request.onCancel);

  return (
    <Modal visible transparent animationType="none" onRequestClose={cancel}>
      <Animated.View style={[styles.backdrop, { opacity: shown }]}>
        <Pressable style={styles.fill} onPress={cancel} focusable={false} aria-hidden />
      </Animated.View>
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.alert,
            { opacity: shown, transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] }) }] },
          ]}
          role="alertdialog"
          accessibilityLabel={request.title}
        >
          <View style={styles.text}>
            <Text style={styles.title}>{request.title}</Text>
            {!!request.message && <Text style={styles.message}>{request.message}</Text>}
          </View>
          <View style={styles.buttons}>
            <Pressable onPress={cancel} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
              <Text style={styles.cancelText}>{request.cancelLabel}</Text>
            </Pressable>
            <View style={styles.divider} />
            <Pressable
              onPress={() => answer(request.onConfirm)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            >
              <Text style={[styles.confirmText, request.destructive && styles.destructiveText]}>{request.confirmLabel}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
