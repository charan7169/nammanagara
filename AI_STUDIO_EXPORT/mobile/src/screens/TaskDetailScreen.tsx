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
import { useNavigation, useRoute } from '@react-navigation/native';
import { api, isNetworkError } from '../api/client';
import { AuthImage } from '../components/AuthImage';
import { StatusBanner } from '../components/StatusBanner';
import { useAppState } from '../contexts/AppStateContext';
import { strings } from '../i18n/strings';
import { getCurrentGpsCoordinates } from '../services/locationService';
import { enqueueOfflineAction } from '../services/offlineQueue';
import { colors } from '../theme/colors';
import type { ApiResponse, DriverTaskDetailData } from '../types';

export const TaskDetailScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { taskId } = route.params as { taskId: string };
  const { settings, refreshQueueCount, lastTaskEventAt } = useAppState();
  const t = strings.en;

  const [task, setTask] = useState<DriverTaskDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updating, setUpdating] = useState(false);

  const loadDetail = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const res = await api.get<ApiResponse<{ task: DriverTaskDetailData }>>(
          `/driver/tasks/${taskId}`
        );
        if (res.data?.task) {
          setTask(res.data.task);
        }
      } catch (err) {
        if (!task) {
          Alert.alert(
            'Error',
            err instanceof Error ? err.message : 'Could not load task details.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [taskId]
  );

  useEffect(() => {
    void loadDetail();
  }, [loadDetail, lastTaskEventAt]);

  const handleTransition = async (
    nextStatus: 'en_route' | 'arrived' | 'in_progress'
  ) => {
    setUpdating(true);
    try {
      const coords = await getCurrentGpsCoordinates(settings.highAccuracyGps);
      const payload = {
        status: nextStatus,
        ...(coords
          ? { latitude: coords.latitude, longitude: coords.longitude }
          : {}),
      };

      await api.patch(`/driver/tasks/${taskId}/status`, payload);
      await loadDetail();
    } catch (err) {
      if (isNetworkError(err)) {
        await enqueueOfflineAction(
          'task_status',
          `status_${taskId}_${nextStatus}`,
          { taskId, status: nextStatus }
        );
        await refreshQueueCount();
        setTask((prev) => (prev ? { ...prev, status: nextStatus } : prev));
        Alert.alert(
          'Saved Offline',
          'You are offline. Status update has been queued and will sync automatically.'
        );
      } else {
        Alert.alert(
          'Update Failed',
          err instanceof Error ? err.message : 'Could not update task status.'
        );
      }
    } finally {
      setUpdating(false);
    }
  };

  if (loading && !task) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!task) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Task not found.</Text>
      </View>
    );
  }

  const nextAction:
    | { label: string; status: 'en_route' | 'arrived' | 'in_progress' }
    | null =
    task.status === 'assigned'
      ? { label: t.startTrip, status: 'en_route' }
      : task.status === 'en_route'
      ? { label: t.markArrived, status: 'arrived' }
      : task.status === 'arrived'
      ? { label: t.startCollection, status: 'in_progress' }
      : null;

  return (
    <View style={styles.wrapper}>
      <StatusBanner />
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDetail(true)}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.card}>
          <View style={styles.topRow}>
            <Text style={styles.complaintNum}>{task.complaintNumber}</Text>
            <View style={styles.statusPill}>
              <Text style={styles.statusPillText}>
                {task.status.replace(/_/g, ' ').toUpperCase()}
              </Text>
            </View>
          </View>

          <Text style={styles.title}>{task.wasteCategory.replace(/_/g, ' ')}</Text>
          <Text style={styles.priority}>
            Priority: {task.priority.toUpperCase()} • Citizen: {task.citizenName}
          </Text>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={20} color={colors.primary} />
            <Text style={styles.infoText}>
              {task.address || task.collectionAreaName || 'GPS Location Pin'}
            </Text>
          </View>

          {task.description && (
            <View style={styles.infoRow}>
              <Ionicons name="document-text-outline" size={20} color={colors.textSecondary} />
              <Text style={styles.infoText}>{task.description}</Text>
            </View>
          )}

          <Pressable
            onPress={() =>
              navigation.navigate('Navigation', {
                taskId: task.id,
                complaintNumber: task.complaintNumber,
                latitude: task.latitude,
                longitude: task.longitude,
                address: task.address,
              })
            }
            style={styles.navBtn}
          >
            <Ionicons name="navigate" size={20} color={colors.primary} />
            <Text style={styles.navBtnText}>{t.navigate}</Text>
          </Pressable>
        </View>

        {/* Action Button */}
        {nextAction && (
          <Pressable
            onPress={() => void handleTransition(nextAction.status)}
            disabled={updating}
            style={({ pressed }) => [
              styles.primaryActionBtn,
              updating && { opacity: 0.7 },
              pressed && { opacity: 0.9 },
            ]}
          >
            {updating ? (
              <ActivityIndicator color={colors.textOnPrimary} />
            ) : (
              <Text style={styles.primaryActionText}>{nextAction.label}</Text>
            )}
          </Pressable>
        )}

        {task.status === 'in_progress' && (
          <Pressable
            onPress={() =>
              navigation.navigate('Completion', {
                taskId: task.id,
                complaintNumber: task.complaintNumber,
              })
            }
            style={({ pressed }) => [
              styles.completeBtn,
              pressed && { opacity: 0.9 },
            ]}
          >
            <Ionicons name="camera" size={24} color={colors.textOnPrimary} />
            <Text style={styles.primaryActionText}>{t.completeTask}</Text>
          </Pressable>
        )}

        {/* Citizen Complaint Photos */}
        {task.photos.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Reported Waste Photos</Text>
            <View style={styles.photoGrid}>
              {task.photos.map((filename) => (
                <AuthImage
                  key={filename}
                  taskId={task.id}
                  filename={filename}
                  style={styles.photo}
                />
              ))}
            </View>
          </View>
        )}

        {/* Completion Photos */}
        {task.completionPhotos.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Completion Evidence Photos</Text>
            <View style={styles.photoGrid}>
              {task.completionPhotos.map((filename) => (
                <AuthImage
                  key={filename}
                  taskId={task.id}
                  filename={filename}
                  style={styles.photo}
                />
              ))}
            </View>
          </View>
        )}

        {/* Timeline */}
        {task.timeline.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Task Timeline</Text>
            {task.timeline.map((item, index) => (
              <View key={`${item.changedAt}_${index}`} style={styles.timelineItem}>
                <View style={styles.timelineDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.timelineStatus}>
                    {item.status.replace(/_/g, ' ').toUpperCase()}
                  </Text>
                  <Text style={styles.timelineDate}>
                    {new Date(item.changedAt).toLocaleString()}
                  </Text>
                  {item.notes && (
                    <Text style={styles.timelineNotes}>{item.notes}</Text>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 16, color: colors.textSecondary, fontWeight: '700' },
  container: { padding: 16, paddingBottom: 36 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  complaintNum: { fontSize: 14, fontWeight: '800', color: colors.textMuted },
  statusPill: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusPillText: { fontSize: 12, fontWeight: '800', color: colors.primary },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.text,
    textTransform: 'capitalize',
  },
  priority: { fontSize: 13, fontWeight: '700', color: colors.textSecondary, marginTop: 4 },
  divider: { height: 1, backgroundColor: colors.borderLight, marginVertical: 12 },
  infoRow: { flexDirection: 'row', gap: 10, marginBottom: 10, alignItems: 'flex-start' },
  infoText: { flex: 1, fontSize: 15, color: colors.text, lineHeight: 22 },
  navBtn: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  navBtnText: { color: colors.primary, fontSize: 15, fontWeight: '800' },
  primaryActionBtn: {
    minHeight: 58,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    elevation: 2,
  },
  completeBtn: {
    minHeight: 58,
    borderRadius: 14,
    backgroundColor: colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 14,
    elevation: 2,
  },
  primaryActionText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 12,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  photo: {
    width: 140,
    height: 140,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
  },
  timelineItem: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    marginTop: 5,
  },
  timelineStatus: { fontSize: 13, fontWeight: '800', color: colors.text },
  timelineDate: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  timelineNotes: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
});
