import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { api } from '../api/client';
import { StatusBanner } from '../components/StatusBanner';
import { TaskCard } from '../components/TaskCard';
import { useAppState } from '../contexts/AppStateContext';
import { getCachedDashboard, setCachedDashboard } from '../services/storage';
import { colors } from '../theme/colors';
import type { ApiResponse, DriverDashboardData, DriverTaskSummary } from '../types';

export const MyTasksScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { lastTaskEventAt } = useAppState();

  const [dashboard, setDashboard] = useState<DriverDashboardData | null>(null);
  const [filter, setFilter] = useState<'all' | 'active'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadTasks = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await api.get<ApiResponse<DriverDashboardData>>('/driver/dashboard');
      if (res.data) {
        setDashboard(res.data);
        await setCachedDashboard(res.data);
      }
    } catch {
      const cached = await getCachedDashboard();
      if (cached) setDashboard(cached);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks, lastTaskEventAt]);

  const allTasks: DriverTaskSummary[] = [
    ...(dashboard?.currentTask ? [dashboard.currentTask] : []),
    ...(dashboard?.upcomingTasks ?? []),
  ];

  const displayedTasks =
    filter === 'active'
      ? allTasks.filter((t) => t.status !== 'assigned')
      : allTasks;

  return (
    <View style={styles.wrapper}>
      <StatusBanner />
      <View style={styles.filterBar}>
        {(['all', 'active'] as const).map((tab) => (
          <Pressable
            key={tab}
            onPress={() => setFilter(tab)}
            style={[styles.filterBtn, filter === tab && styles.filterBtnActive]}
          >
            <Text
              style={[
                styles.filterText,
                filter === tab && styles.filterTextActive,
              ]}
            >
              {tab === 'all' ? `All Assigned (${allTasks.length})` : 'In Progress'}
            </Text>
          </Pressable>
        ))}
      </View>

      {loading && !dashboard ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadTasks(true)}
              colors={[colors.primary]}
            />
          }
        >
          {displayedTasks.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="clipboard-outline" size={44} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No Tasks Found</Text>
              <Text style={styles.emptyDesc}>
                Assigned waste collection tasks will appear here automatically while you are on duty.
              </Text>
            </View>
          ) : (
            displayedTasks.map((task, idx) => (
              <TaskCard
                key={task.id}
                task={task}
                highlight={idx === 0 && dashboard?.currentTask?.id === task.id}
                onPress={() => navigation.navigate('TaskDetail', { taskId: task.id })}
                onNavigate={() =>
                  navigation.navigate('Navigation', {
                    taskId: task.id,
                    complaintNumber: task.complaintNumber,
                    latitude: task.latitude,
                    longitude: task.longitude,
                    address: task.address,
                  })
                }
              />
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: colors.background,
  },
  filterBar: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  filterBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textSecondary,
  },
  filterTextActive: {
    color: colors.textOnPrimary,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    padding: 16,
    paddingBottom: 32,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    marginTop: 12,
  },
  emptyDesc: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
