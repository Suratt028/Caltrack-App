import React, { useRef, useState } from 'react';
import { Animated, Pressable } from 'react-native';
import { animateTo, springs } from '../theme/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable that shrinks slightly under the finger and springs back, like iOS buttons. */
export default function PressableScale({ style, scaleTo = 0.97, onPressIn, onPressOut, ...props }) {
  const scale = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);

  return (
    <AnimatedPressable
      {...props}
      onPressIn={(event) => {
        setPressed(true);
        animateTo(scale, scaleTo, springs.press);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        animateTo(scale, 1, springs.press);
        onPressOut?.(event);
      }}
      style={[typeof style === 'function' ? style({ pressed }) : style, { transform: [{ scale }] }]}
    />
  );
}
