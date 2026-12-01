import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import type { DriverTaskSummary } from '../types';

interface TaskCardProps {
  task: DriverTaskSummary;
  onPress: () => void;
  onNavigate?: () => void;
  highlight?: boolean;
}

const PRIORITY_COLORS: Record<string, { bg: string; text: string }> = {
  urgent: { bg: '#FEE2E2', text: '#991B1B' },
  high: { bg: '#FFEDD5', text: '#9A3412' },
  medium: { bg: '#FEF3C7', text: '#92400E' },
  low: { bg: '#DCFCE7', text: '#166534' },
};

const STATUS_LABELS: Record<string, string> = {
  assigned: 'ASSIGNED',
  en_route: 'EN ROUTE',
  arrived: 'ARRIVED',
  in_progress: 'IN PROGRESS',
};

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  onPress,
  onNavigate,
  highlight = false,
}) => {
  const priorityStyle = PRIORITY_COLORS[task.priority] ?? PRIORITY_COLORS.medium;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        highlight && styles.highlightCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: priorityStyle.bg }]}>
            <Text style={[styles.badgeText, { color: priorityStyle.text }]}>
              {task.priority.toUpperCase()}
            </Text>
          </View>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>
              {STATUS_LABELS[task.status] ?? task.status.toUpperCase()}
            </Text>
          </View>
        </View>
        <Text style={styles.complaintNumber}>{task.complaintNumber}</Text>
      </View>

      <Text style={styles.category}>{task.wasteCategory.replace(/_/g, ' ')}</Text>

      <View style={styles.infoRow}>
        <Ionicons name="location-outline" size={18} color={colors.textSecondary} />
        <Text style={styles.address} numberOfLines={2}>
          {task.address || task.collectionAreaName || 'GPS Location Pin'}
        </Text>
      </View>

      <View style={styles.metaRow}>
        {task.distanceKm !== null && (
          <View style={styles.metaChip}>
            <Ionicons name="navigate-outline" size={14} color={colors.primary} />
            <Text style={styles.metaText}>{task.distanceKm.toFixed(1)} km</Text>
          </View>
        )}
        {task.estimatedMinutes !== null && (
          <View style={styles.metaChip}>
            <Ionicons name="time-outline" size={14} color={colors.primary} />
            <Text style={styles.metaText}>~{task.estimatedMinutes} min</Text>
          </View>
        )}
        {task.collectionAreaName && (
          <View style={styles.metaChip}>
            <Ionicons name="map-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.metaText}>{task.collectionAreaName}</Text>
          </View>
        )}
      </View>

      <View style={styles.actionsRow}>
        <Pressable onPress={onPress} style={styles.detailBtn}>
          <Text style={styles.detailBtnText}>OPEN TASK</Text>
        </Pressable>
        {onNavigate && (
          <Pressable onPress={onNavigate} style={styles.navBtn}>
            <Ionicons name="navigate" size={18} color={colors.textOnPrimary} />
            <Text style={styles.navBtnText}>NAVIGATE</Text>
          </Pressable>
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 12,
    elevation: 2,
  },
  highlightCard: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  pressed: {
    opacity: 0.92,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  statusBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primary,
  },
  complaintNumber: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
  },
  category: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    textTransform: 'capitalize',
    marginBottom: 6,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 10,
  },
  address: {
    flex: 1,
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  detailBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailBtnText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  navBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  navBtnText: {
    color: colors.textOnPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
});
