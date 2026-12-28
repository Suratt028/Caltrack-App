import React from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import Banner from './Banner';
import { colors } from '../theme/colors';
import { todayKey } from '../utils/calculations';
import { confirmAction } from '../utils/confirm';
import { dayLabel } from '../utils/logDate';
import styles from '../style/components/ChatHistoryStyles';

function HistoryList({ history, disabled, enabled, error, onNew, onOpen, onRemove, onRemoveAll }) {
  const { conversations, listState, currentId, refresh } = history;
  let empty = null;
  if (!enabled) empty = <Text style={styles.note}>โหมดทดลองไม่เก็บประวัติ สมัครหรือเข้าสู่ระบบเพื่อคุยต่อภายหลังได้</Text>;
  else if (listState === 'loading') empty = <ActivityIndicator accessibilityLabel="กำลังโหลดประวัติ" color={colors.primary} />;
  else if (listState === 'error') empty = <Banner tone="error" message="โหลดประวัติไม่สำเร็จ" actionTitle="ลองอีกครั้ง" onAction={refresh} />;
  else empty = <Text style={styles.note}>ยังไม่มีบทสนทนา</Text>;

  const askRemoveAll = () => confirmAction({
    title: 'ลบประวัติแชตทั้งหมด?',
    message: `บทสนทนา ${conversations.length} รายการจะถูกลบถาวร บันทึกอาหารไม่ถูกลบ`,
    confirmLabel: 'ลบทั้งหมด',
    onConfirm: onRemoveAll,
  });

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>ประวัติแชต</Text>
      <Pressable accessibilityRole="button" disabled={disabled} onPress={onNew}
        style={({ pressed }) => [styles.new, pressed && styles.pressed, disabled && styles.disabled]}>
        <Ionicons name="create-outline" size={19} color={colors.primary} />
        <Text style={styles.link}>แชทใหม่</Text>
      </Pressable>
      {!!error && <Banner tone="error" message={error} />}
      <FlatList
        data={enabled ? conversations : []}
        keyExtractor={({ id }) => id}
        style={styles.list}
        ListEmptyComponent={empty}
        renderItem={({ item }) => {
          const day = dayLabel(todayKey(new Date(item.updatedAt)));
          return (
            <View style={[styles.row, item.id === currentId && styles.active]}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: item.id === currentId }}
                accessibilityLabel={`เปิดบทสนทนา ${item.title} ${day}`} disabled={disabled} onPress={() => onOpen(item.id)}
                style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
                <Text numberOfLines={1} style={styles.name}>{item.title}</Text>
                <Text style={styles.date}>{day}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`ลบบทสนทนา ${item.title}`} disabled={disabled}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                onPress={() => confirmAction({
                  title: 'ลบบทสนทนานี้?', message: item.title, confirmLabel: 'ลบ', onConfirm: () => onRemove(item.id),
                })}>
                <Ionicons name="trash-outline" size={18} color={colors.inkMuted} />
              </Pressable>
            </View>
          );
        }}
      />
      {enabled && conversations.length > 0 && (
        <Pressable accessibilityRole="button" disabled={disabled} onPress={askRemoveAll} style={styles.removeAll}>
          <Text style={styles.danger}>ลบประวัติทั้งหมด</Text>
        </Pressable>
      )}
      {enabled && <Text style={styles.note}>บทสนทนาเก็บไว้ในบัญชีของคุณสูงสุด 50 รายการ จนกว่าคุณจะลบ</Text>}
    </View>
  );
}

/** Earlier conversations: a column on wide screens, a drawer that `visible` opens on phones. */
export default function ChatHistory({ wide, visible, onClose, ...props }) {
  if (wide) return <View style={styles.column}><HistoryList {...props} /></View>;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <SafeAreaView style={styles.drawer} accessibilityViewIsModal>
          <HistoryList {...props} />
        </SafeAreaView>
        <Pressable accessibilityRole="button" accessibilityLabel="ปิดประวัติ" style={styles.backdrop} onPress={onClose} />
      </View>
    </Modal>
  );
}
