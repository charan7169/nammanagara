import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useAuth } from '../contexts/AuthContext';
import { strings } from '../i18n/strings';
import {
  getCurrentGpsCoordinates,
  isBackgroundTrackingActive,
  startBackgroundLocationTracking,
  stopBackgroundLocationTracking,
} from '../services/locationService';
import { getCachedDashboard, setCachedDashboard } from '../services/storage';
import { colors } from '../theme/colors';
import type { ApiResponse, DriverDashboardData } from '../types';

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { isSocketConnected, lastTaskEventAt, settings, unreadCount } = useAppState();
  const t = strings.en;

  const [dashboard, setDashboard] = useState<DriverDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dutyBusy, setDutyBusy] = useState(false);
  const [gpsTracking, setGpsTracking] = useState(false);

  const loadDashboard = useCallback(async (isRefresh = false) => {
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
    void loadDashboard();
  }, [loadDashboard, lastTaskEventAt]);

  const isOnDuty = Boolean(dashboard?.activeSession);

  useEffect(() => {
    let mounted = true;
    const syncTrackingState = async () => {
      if (isOnDuty) {
        const active = await isBackgroundTrackingActive();
        if (!active) {
          const started = await startBackgroundLocationTracking(settings.highAccuracyGps);
          if (mounted) setGpsTracking(started);
        } else if (mounted) {
          setGpsTracking(true);
        }
      } else {
        await stopBackgroundLocationTracking();
        if (mounted) setGpsTracking(false);
      }
    };
    void syncTrackingState();
    return () => {
      mounted = false;
    };
  }, [isOnDuty, settings.highAccuracyGps]);

  const handleStartDuty = async () => {
    setDutyBusy(true);
    try {
      const coords = await getCurrentGpsCoordinates(settings.highAccuracyGps);
      await api.post('/driver/duty/start', coords ?? {});
      const started = await startBackgroundLocationTracking(settings.highAccuracyGps);
      setGpsTracking(started);
      await loadDashboard();
      Alert.alert(
        'Duty Started',
        started
          ? 'You are now On Duty. Background GPS tracking is active.'
          : 'You are now On Duty. Enable location permissions for live GPS tracking.'
      );
    } catch (err) {
      Alert.alert(
        'Cannot Start Duty',
        err instanceof Error ? err.message : 'Failed to start duty session.'
      );
    } finally {
      setDutyBusy(false);
    }
  };

  const handleEndDuty = () => {
    Alert.alert(
      'End Duty Session?',
      'Background GPS tracking will stop and you will no longer receive new tasks.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End Duty',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setDutyBusy(true);
              try {
                await api.post('/driver/duty/end', {});
                await stopBackgroundLocationTracking();
                setGpsTracking(false);
                await loadDashboard();
              } catch (err) {
                Alert.alert(
                  'Cannot End Duty',
                  err instanceof Error ? err.message : 'Failed to end duty.'
                );
              } finally {
                setDutyBusy(false);
              }
            })();
          },
        },
      ]
    );
  };

  if (loading && !dashboard) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading collector dashboard...</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <StatusBanner />
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboard(true)}
            colors={[colors.primary]}
          />
        }
      >
        {/* Unit & Driver Header */}
        <View style={styles.headerCard}>
          <View style={styles.headerTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.greeting}>Welcome, {user?.name ?? 'Collector'}</Text>
              <Text style={styles.unitName}>
                {dashboard?.unit
                  ? `${dashboard.unit.unitCode} • ${dashboard.unit.unitName}`
                  : 'No Collector Unit Assigned'}
              </Text>
              {dashboard?.unit?.vehicle && (
                <Text style={styles.vehicleText}>
                  {dashboard.unit.vehicle.registrationNumber} (
                  {dashboard.unit.vehicle.vehicleType})
                </Text>
              )}
            </View>
            <Pressable
              onPress={() => navigation.navigate('Notifications')}
              style={styles.bellBtn}
            >
              <Ionicons name="notifications-outline" size={24} color={colors.textOnPrimary} />
              {unreadCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              )}
            </Pressable>
          </View>

          <View style={styles.pillRow}>
            <View
              style={[
                styles.statusPill,
                { backgroundColor: isOnDuty ? '#15803D' : 'rgba(255,255,255,0.18)' },
              ]}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: isOnDuty ? '#86EFAC' : '#CBD5E1' },
                ]}
              />
              <Text style={styles.pillText}>{isOnDuty ? t.onDuty : t.offDuty}</Text>
            </View>

            <View style={styles.statusPill}>
              <Ionicons
                name={gpsTracking ? 'navigate' : 'navigate-outline'}
                size={14}
                color={colors.textOnPrimary}
              />
              <Text style={styles.pillText}>
                {gpsTracking ? t.gpsActive : t.gpsInactive}
              </Text>
            </View>

            <View style={styles.statusPill}>
              <Ionicons
                name={isSocketConnected ? 'radio' : 'radio-outline'}
                size={14}
                color={colors.textOnPrimary}
              />
              <Text style={styles.pillText}>
                {isSocketConnected ? 'Live' : 'Reconnecting'}
              </Text>
            </View>
          </View>
        </View>

        {/* Duty Action Button */}
        <Pressable
          onPress={isOnDuty ? handleEndDuty : () => void handleStartDuty()}
          disabled={dutyBusy || !dashboard?.unit}
          style={({ pressed }) => [
            styles.dutyBtn,
            isOnDuty ? styles.endDutyBtn : styles.startDutyBtn,
            (dutyBusy || !dashboard?.unit) && { opacity: 0.6 },
            pressed && { opacity: 0.9 },
          ]}
        >
          {dutyBusy ? (
            <ActivityIndicator color={colors.textOnPrimary} />
          ) : (
            <>
              <Ionicons
                name={isOnDuty ? 'stop-circle-outline' : 'play-circle-outline'}
                size={26}
                color={colors.textOnPrimary}
              />
              <Text style={styles.dutyBtnText}>
                {isOnDuty ? t.endDuty : t.startDuty}
              </Text>
            </>
          )}
        </Pressable>

        {/* Stats Row */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{dashboard?.stats.completedToday ?? 0}</Text>
            <Text style={styles.statLabel}>{t.completedToday}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{dashboard?.stats.pendingCount ?? 0}</Text>
            <Text style={styles.statLabel}>{t.pendingTasks}</Text>
          </View>
        </View>

        {/* Current Task */}
        <Text style={styles.sectionTitle}>{t.activeTask}</Text>
        {dashboard?.currentTask ? (
          <TaskCard
            task={dashboard.currentTask}
            highlight
            onPress={() =>
              navigation.navigate('TaskDetail', { taskId: dashboard.currentTask!.id })
            }
            onNavigate={() =>
              navigation.navigate('Navigation', {
                taskId: dashboard.currentTask!.id,
                complaintNumber: dashboard.currentTask!.complaintNumber,
                latitude: dashboard.currentTask!.latitude,
                longitude: dashboard.currentTask!.longitude,
                address: dashboard.currentTask!.address,
              })
            }
          />
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="checkmark-done-circle-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>{t.noActiveTask}</Text>
            <Text style={styles.emptyDesc}>{t.noActiveTaskDesc}</Text>
          </View>
        )}

        {/* Upcoming Tasks Preview */}
        {dashboard?.upcomingTasks && dashboard.upcomingTasks.length > 0 && (
          <>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>
                {t.upcomingTasks} ({dashboard.upcomingTasks.length})
              </Text>
              <Pressable onPress={() => navigation.navigate('TasksTab')}>
                <Text style={styles.seeAllText}>View All</Text>
              </Pressable>
            </View>
            {dashboard.upcomingTasks.slice(0, 2).map((task) => (
              <TaskCard
                key={task.id}
                task={task}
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
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 15,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  container: {
    padding: 16,
    paddingBottom: 32,
  },
  headerCard: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  greeting: {
    fontSize: 14,
    color: colors.primaryBorder,
    fontWeight: '700',
  },
  unitName: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.textOnPrimary,
    marginTop: 2,
  },
  vehicleText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 3,
  },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pillText: {
    color: colors.textOnPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  dutyBtn: {
    minHeight: 58,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 14,
    elevation: 2,
  },
  startDutyBtn: {
    backgroundColor: colors.success,
  },
  endDutyBtn: {
    backgroundColor: colors.danger,
  },
  dutyBtnText: {
    color: colors.textOnPrimary,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 18,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 28,
    fontWeight: '900',
    color: colors.primary,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: 4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.textSecondary,
    letterSpacing: 0.6,
    marginBottom: 10,
    marginTop: 4,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.primary,
    marginBottom: 10,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 16,
  },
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
    lineHeight: 20,
  },
});
