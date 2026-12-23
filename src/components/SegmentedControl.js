import React, { useEffect, useRef, useState } from 'react';
import { Animated, View, Pressable } from 'react-native';
import { Text } from './AppText';
import { spacing } from '../theme/colors';
import { animateTo, springs } from '../theme/motion';
import { hapticSelect } from '../utils/haptics';
import styles from '../style/components/SegmentedControlStyles';

/**
 * iOS-style segmented control (meals, trends ranges) with a sliding thumb.
 * Radio semantics so screen readers announce the selected option.
 */
export default function SegmentedControl({ options = [], value, onChange, label, size = 'md', muted = false }) {
  const [trackWidth, setTrackWidth] = useState(0);
  const thumbX = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const index = options.findIndex((option) => option.value === value);
  const thumbWidth = Math.max((trackWidth - spacing.xs * (options.length + 1)) / Math.max(options.length, 1), 0);
  const target = index * (thumbWidth + spacing.xs);

  // The thumb slides between options; the first placement and resizes don't animate.
  const lastWidth = useRef(0);
  useEffect(() => {
    if (!trackWidth || index < 0) return;
    if (placed.current && lastWidth.current === thumbWidth) animateTo(thumbX, target, springs.snappy);
    else thumbX.setValue(target);
    placed.current = true;
    lastWidth.current = thumbWidth;
  }, [trackWidth, thumbWidth, target, index, thumbX]);

  return (
    <View
      style={[styles.track, muted && styles.trackMuted]}
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {trackWidth > 0 && index >= 0 && (
        <Animated.View style={[styles.thumb, { width: thumbWidth, transform: [{ translateX: thumbX }] }]} />
      )}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => {
              if (!selected) hapticSelect();
              onChange(option.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            style={({ pressed }) => [
              styles.segment,
              size === 'sm' && styles.segmentSm,
              pressed && !selected && styles.segmentPressed,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segmentText,
                size === 'sm' && styles.segmentTextSm,
                selected && styles.segmentTextSelected,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
