import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { animateTo, springs } from '../theme/motion';

/** Slides a pushed screen in from the right on web; native stacks already do this themselves. */
export default function PushTransition({ children }) {
  const { width } = useWindowDimensions();
  const progress = useRef(new Animated.Value(Platform.OS === 'web' ? 0 : 1)).current;

  useEffect(() => {
    if (Platform.OS === 'web') animateTo(progress, 1, springs.smooth);
  }, [progress]);

  const distance = Math.min(width, 120);
  return (
    <View style={styles.frame}>
      <Animated.View
        style={{
          flex: 1,
          opacity: progress,
          transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Without this the part still off to the right widens the page, and phone
  // browsers zoom the whole page out to fit it and stay that way.
  frame: { flex: 1, overflow: 'hidden' },
});
