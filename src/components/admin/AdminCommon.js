import React from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';
import { Text } from '../AppText';
import styles from '../../style/screens/AdminScreenStyles';
import { API_BASE_URL } from '../../config';
import { fetchWithTimeout } from '../../services/atlasService';
import useDeviceLayout from '../../utils/useDeviceLayout';

// Authenticated JSON request for admin sub-pages. If the server can't be reached,
// it rejects with a Thai "can't reach the server" message, not the browser's "Failed to fetch".
export async function adminRequest(path, token, options = {}) {
  // Sub-tabs receive a session. Only its transport sees the raw token.
  if (typeof token?.request === 'function') return token.request(path, options);
  const { download, ...init } = options;
  const response = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  }, download ? { timeoutMs: 60000 } : undefined);
  // Keep reading the blob inside the session guard, even after headers arrive.
  if (download && response.ok) return response.blob();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error || 'Request failed');
    error.status = response.status;
    throw error;
  }
  return data;
}

// Side effects such as downloads and alerts outlive React state updates.
export function useAdminTabActive(session) {
  const mounted = React.useRef(false);
  React.useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, [session]);
  return () => mounted.current && session.isActive();
}

// window.alert only exists on web; native needs Alert.alert.
// (For confirmations use confirmAsync from src/utils/confirm.)
export function notify(message) {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert('', message);
}

export function formatDate(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Table wrapper: below desktop width the columns keep their size and the table scrolls sideways. */
export function WideTable({ children }) {
  const { isDesktop } = useDeviceLayout();
  if (isDesktop) return children;
  return (
    <ScrollView horizontal contentContainerStyle={{ minWidth: 720, flexGrow: 1 }}>
      <View style={{ flex: 1 }}>{children}</View>
    </ScrollView>
  );
}

export function Badge({ children, color = 'green' }) {
  return <Text style={[styles.badge, styles[`badge_${color}`]]}>{children}</Text>;
}

export function Title({ name, detail }) {
  return (
    <>
      <Text style={styles.title}>{name}</Text>
      <Text style={styles.detail}>{detail}</Text>
    </>
  );
}

export function Stat({ icon, value, label, tone }) {
  return (
    <Card>
      <View style={[styles.statIcon, styles[`tone_${tone}`]]}>
        <Text style={styles.statIconText}>{icon}</Text>
      </View>
      <Text style={styles.statValue}>{value ?? '-'}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statHint}>Live data from API</Text>
    </Card>
  );
}
