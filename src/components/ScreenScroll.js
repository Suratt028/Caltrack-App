import React, { useContext, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { Text } from './AppText';
import useDeviceLayout from '../utils/useDeviceLayout';
import styles from '../style/components/ScreenScrollStyles';

// Scroll distance over which the large title hands over to the compact bar.
const FADE = [28, 56];

/**
 * ScrollView for a tab screen, with the iOS title behaviour: once the large
 * title has scrolled away, `title` appears in a slim translucent bar; tapping
 * the bar goes back to the top. Also leaves room for the translucent tab bar.
 * Desktop has its own top bar, so it stays a plain ScrollView there.
 */
export default function ScreenScroll({ title, contentContainerStyle, children, ...props }) {
  const { isDesktop } = useDeviceLayout();
  const compact = !(Platform.OS === 'web' && isDesktop);
  const tabBarHeight = useContext(BottomTabBarHeightContext) || 0;
  const scrollRef = useRef(null);
  const offset = useRef(new Animated.Value(0)).current;
  const [collapsed, setCollapsed] = useState(false);

  const onScroll = useRef(
    Animated.event([{ nativeEvent: { contentOffset: { y: offset } } }], {
      useNativeDriver: Platform.OS !== 'web',
      listener: (event) => setCollapsed(event.nativeEvent.contentOffset.y > FADE[1]),
    })
  ).current;

  const flat = StyleSheet.flatten(contentContainerStyle) || {};
  const contentStyle = compact && tabBarHeight
    ? [contentContainerStyle, { paddingBottom: (Number(flat.paddingBottom ?? flat.padding) || 0) + tabBarHeight }]
    : contentContainerStyle;
  const opacity = offset.interpolate({ inputRange: FADE, outputRange: [0, 1], extrapolate: 'clamp' });
  const lift = offset.interpolate({ inputRange: FADE, outputRange: [6, 0], extrapolate: 'clamp' });

  return (
    <View style={styles.fill}>
      <Animated.ScrollView
        ref={scrollRef}
        contentContainerStyle={contentStyle}
        onScroll={onScroll}
        scrollEventThrottle={16}
        scrollIndicatorInsets={{ bottom: compact ? tabBarHeight : 0 }}
        {...props}
      >
        {children}
      </Animated.ScrollView>
      {compact && !!title && (
        // The large title already names the screen, so assistive tech skips this copy.
        <Animated.View
          style={[styles.bar, { opacity, pointerEvents: collapsed ? 'auto' : 'none' }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
        >
          <Pressable style={styles.barPress} focusable={false} onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}>
            <Animated.View style={{ transform: [{ translateY: lift }] }}>
              <Text style={styles.barTitle} numberOfLines={1}>{title}</Text>
            </Animated.View>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}
