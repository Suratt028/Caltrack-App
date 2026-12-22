import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';

// iOS describes springs by response (seconds) and damping fraction; React
// Native wants stiffness and damping. Critically damped = 1, lower = more bounce.
const spring = (response, dampingFraction) => ({
  stiffness: (2 * Math.PI / response) ** 2,
  damping: (4 * Math.PI * dampingFraction) / response,
  mass: 1,
  useNativeDriver: Platform.OS !== 'web',
});

export const springs = {
  press: spring(0.25, 0.8), // buttons and rows under the finger
  snappy: spring(0.32, 0.86), // segmented control, small moves
  smooth: spring(0.42, 1), // cards and pushed screens, no overshoot
  // Moves in pixels, so it counts as settled within half a pixel; the default
  // threshold would keep a closed sheet blocking the page for another second.
  sheet: { ...spring(0.42, 1), restDisplacementThreshold: 0.5, restSpeedThreshold: 5 },
  bouncy: spring(0.4, 0.6), // tab icon when its tab opens
};

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((on) => { reduceMotion = Boolean(on); }).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (on) => { reduceMotion = Boolean(on); });

/** Springs `value` to `toValue`, or jumps there when the person asked for less motion. */
export function animateTo(value, toValue, config = springs.snappy, onEnd) {
  if (reduceMotion) {
    value.stopAnimation();
    value.setValue(toValue);
    onEnd?.({ finished: true });
    return;
  }
  Animated.spring(value, { toValue, ...config }).start(onEnd);
}

/** A number that eases from where it is to `target`, for rings, bars and totals. */
export function useTween(target, duration = 700) {
  const [shown, setShown] = useState(reduceMotion ? target : 0);
  const current = useRef(shown);

  useEffect(() => {
    const from = current.current;
    if (reduceMotion || from === target) {
      current.current = target;
      setShown(target);
      return undefined;
    }
    const progress = new Animated.Value(0);
    const listener = progress.addListener(({ value }) => {
      current.current = from + (target - from) * value;
      setShown(current.current);
    });
    Animated.timing(progress, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => {
      progress.stopAnimation();
      progress.removeListener(listener);
    };
  }, [target, duration]);

  return shown;
}
