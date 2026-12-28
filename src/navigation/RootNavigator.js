import React from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import navStyles from '../style/NavigationStyles';

import HomeScreen from '../screens/HomeScreen';
import ChatScreen from '../screens/ChatScreen';
import LogScreen from '../screens/LogScreen';
import ScanScreen from '../screens/ScanScreen';
import TrendsScreen from '../screens/TrendsScreen';
import ProfileScreen from '../screens/ProfileScreen';

// Flow screen pushed above the tabs (reached from Log search results).
import PortionScreen from '../screens/PortionScreen';
import PushTransition from '../components/PushTransition';
import TabIcon from '../components/TabIcon';
import NoLogReminderScheduler from '../components/NoLogReminderScheduler';
import { DesktopSideBar, DesktopTopBar } from '../components/DesktopNav';
import { hapticSelect } from '../utils/haptics';
import useDeviceLayout from '../utils/useDeviceLayout';

const NAV_THEME = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, card: colors.surface, border: colors.border } };

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const WEB_PORTION_FRAME =
  Platform.OS === 'web' ? { width: '100%', maxWidth: 1120, alignSelf: 'center' } : undefined;

// Tabs fill the window beside the side bar. Scan has no column of its own, so on a
// wide screen its buttons would stretch from edge to edge.
const WEB_SCAN_FRAME =
  Platform.OS === 'web' ? { width: '100%', maxWidth: 900, alignSelf: 'center' } : undefined;

const WEB_LINKING = {
  prefixes: [],
  config: {
    screens: {
      Tabs: {
        path: '',
        screens: {
          Home: '',
          Log: 'log',
          Scan: 'scan',
          Trends: 'trends',
          Profile: 'profile',
        },
      },
      Chat: 'chat',
      Portion: {
        path: 'log/portion/:foodId',
        // The food object can't live in a URL; React Navigation drops 'undefined'
        // values, and the screen loads the food by id after a reload.
        stringify: { food: () => 'undefined' },
      },
    },
  },
};

// Focused / unfocused icon pairs so the active tab always looks active.
const TAB_ICONS = {
  Home: ['home', 'home-outline'],
  Log: ['clipboard', 'clipboard-outline'],
  Scan: ['scan', 'scan-outline'],
  Trends: ['stats-chart', 'stats-chart-outline'],
  Profile: ['person', 'person-outline'],
};

const PushedPortion = (props) => (
  <PushTransition>
    <PortionScreen {...props} />
  </PushTransition>
);

// The five primary tabs. Flow screens (Portion) sit above these in the stack.
function Tabs({ navigation }) {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 8);
  // Desktop web: side navigation + top bar (Figma "Desktop web home").
  const { isDesktop } = useDeviceLayout();
  const desktop = Platform.OS === 'web' && isDesktop;

  const tabs = (
    <>
    {/* Evening "nothing logged yet" push reminders (phones only). */}
    <NoLogReminderScheduler />
    <Tab.Navigator
      screenListeners={{ tabPress: hapticSelect }}
      tabBar={desktop ? (props) => <DesktopSideBar {...props} /> : undefined}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarPosition: desktop ? 'left' : 'bottom',
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: [navStyles.tabBar, { height: 64 + bottomPadding, paddingBottom: bottomPadding }],
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: navStyles.tabLabel,
        tabBarIcon: ({ color, size, focused }) => {
          const [activeIcon, inactiveIcon] = TAB_ICONS[route.name] || ['ellipse', 'ellipse-outline'];
          return <TabIcon name={focused ? activeIcon : inactiveIcon} size={size} color={color} focused={focused} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'หน้าหลัก' }} />
      <Tab.Screen
        name="Log"
        component={LogScreen}
        options={{ tabBarLabel: 'บันทึก', tabBarAccessibilityLabel: 'บันทึกอาหาร' }}
      />
      <Tab.Screen
        name="Scan"
        component={ScanScreen}
        options={{ tabBarLabel: 'สแกน', tabBarAccessibilityLabel: 'สแกนอาหารด้วย AI', sceneStyle: WEB_SCAN_FRAME }}
      />
      <Tab.Screen name="Trends" component={TrendsScreen} options={{ tabBarLabel: 'แนวโน้ม' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'โปรไฟล์' }} />
    </Tab.Navigator>
    </>
  );

  if (!desktop) return tabs;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <DesktopTopBar onOpenProfile={() => navigation.navigate('Tabs', { screen: 'Profile' })} />
      <View style={{ flex: 1 }}>{tabs}</View>
    </View>
  );
}

export default function RootNavigator() {
  return (
    <NavigationContainer theme={NAV_THEME} linking={Platform.OS === 'web' ? WEB_LINKING : undefined}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
        }}
      >
        {/* The tab navigator lives under the "Tabs" route so flow screens can
            be pushed on top and still navigate back into a specific tab. */}
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen name="Portion" component={PushedPortion} options={{ contentStyle: WEB_PORTION_FRAME }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
