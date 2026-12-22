import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { animateTo, springs } from '../theme/motion';
import styles from '../style/components/CardStyles';

export default function Card({ children, style }) {
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => animateTo(entrance, 1, springs.smooth), [entrance]);

  return (
    <Animated.View
      style={[
        styles.card,
        { opacity: entrance, transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}
