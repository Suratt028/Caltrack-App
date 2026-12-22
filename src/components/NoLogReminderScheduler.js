import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { isDemoUser } from '../data/demoData';
import { useFoodLogs } from '../data/useUserData';
import { remindersSupported, rescheduleNoLogReminders, rescheduleNoticeReminders } from '../services/reminderService';
import { fetchActiveAnnouncements } from './AnnouncementsBanner';
import { noticeReminderPlan } from '../utils/noticeReminders';

const NOTICE_SYNC_MS = 30 * 60 * 1000;

/**
 * Renders nothing. While signed in, keeps the week's "nothing logged yet"
 * reminders in step with the food log, and opens the Log tab when one is tapped.
 */
export default function NoLogReminderScheduler() {
  const { user } = useApp();
  const { logsByDay } = useFoodLogs();
  const navigation = useNavigation();
  const asked = useRef(false);

  // Key on which days have entries so unrelated edits don't reschedule.
  const loggedDays = Object.keys(logsByDay || {})
    .filter((key) => (logsByDay[key] || []).length > 0)
    .sort()
    .join(',');

  useEffect(() => {
    // Sample data shouldn't ask for notification permission or schedule anything.
    if (!remindersSupported || isDemoUser(user)) return;
    const ask = !asked.current;
    asked.current = true;
    rescheduleNoLogReminders(logsByDay, { ask }).catch((error) =>
      console.warn('No-log reminders could not be scheduled:', error?.message)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedDays]);

  // Admin notices: a local reminder 30 minutes before each upcoming one.
  useEffect(() => {
    if (!remindersSupported) return undefined;
    const sync = () =>
      fetchActiveAnnouncements()
        .then((notices) => rescheduleNoticeReminders(noticeReminderPlan(notices)))
        .catch(() => {}); // Optional; never disturb the app over it.
    sync();
    const timer = setInterval(sync, NOTICE_SYNC_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!remindersSupported) return undefined;
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const screen = response?.notification?.request?.content?.data?.screen;
      if (screen === 'Log' || screen === 'Home') {
        navigation.navigate('Tabs', { screen });
      }
    });
    return () => sub.remove();
  }, [navigation]);

  return null;
}
