import React, { useEffect } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAppState } from '../contexts/AppStateContext';
import { strings } from '../i18n/strings';
import { colors } from '../theme/colors';
import type { CollectorNotification } from '../types';

export const NotificationsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { notifications, markAllNotificationsRead, clearNotifications } =
    useAppState();
  const t = strings.en;

  useEffect(() => {
    void markAllNotificationsRead();
  }, [markAllNotificationsRead]);

  const renderItem = ({ item }: { item: CollectorNotification }) => (
    <Pressable
      onPress={() => {
        if (item.taskId) {
          navigation.navigate('TaskDetail', { taskId: item.taskId });
        }
      }}
      style={styles.card}
    >
      <View style={styles.iconWrap}>
        <Ionicons
          name={
            item.type === 'task_assigned'
              ? 'clipboard-outline'
              : 'checkmark-circle-outline'
          }
          size={22}
          color={colors.primary}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.body}>{item.body}</Text>
        <Text style={styles.time}>
          {new Date(item.receivedAt).toLocaleString()}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View style={styles.wrapper}>
      {notifications.length > 0 && (
        <View style={styles.topBar}>
          <Text style={styles.countText}>
            {notifications.length} notification(s)
          </Text>
          <Pressable onPress={() => void clearNotifications()}>
            <Text style={styles.clearText}>Clear All</Text>
          </Pressable>
        </View>
      )}

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={
          notifications.length === 0 ? styles.emptyContainer : styles.listContainer
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons
              name="notifications-off-outline"
              size={44}
              color={colors.textMuted}
            />
            <Text style={styles.emptyTitle}>{t.noNotifications}</Text>
            <Text style={styles.emptyDesc}>
              Real-time task assignments and verification alerts will appear here.
            </Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  countText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  clearText: { fontSize: 13, fontWeight: '800', color: colors.danger },
  listContainer: { padding: 16 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  card: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  body: { fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  time: { fontSize: 11, color: colors.textMuted, marginTop: 6 },
  emptyBox: { alignItems: 'center' },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    marginTop: 10,
  },
  emptyDesc: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
  },
});
