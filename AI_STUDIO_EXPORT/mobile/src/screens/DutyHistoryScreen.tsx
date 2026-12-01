import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import { strings } from '../i18n/strings';
import { colors } from '../theme/colors';
import type { DriverHistoryItem, DriverHistoryResponse } from '../types';

type DateRange = 'today' | 'week' | 'month';

export const DutyHistoryScreen: React.FC = () => {
  const t = strings.en;
  const [range, setRange] = useState<DateRange>('today');
  const [items, setItems] = useState<DriverHistoryItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, verifiedCount: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadHistory = useCallback(
    async (selectedRange: DateRange, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.get<DriverHistoryResponse>(
          `/driver/history?range=${selectedRange}`
        );
        setItems(res.data ?? []);
        setSummary(res.summary ?? { total: 0, verifiedCount: 0 });
      } catch {
        // Keep existing state when offline
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadHistory(range);
  }, [range, loadHistory]);

  const verificationRate =
    summary.total > 0
      ? Math.round((summary.verifiedCount / summary.total) * 100)
      : 0;

  return (
    <View style={styles.wrapper}>
      <View style={styles.filterRow}>
        {(['today', 'week', 'month'] as const).map((r) => (
          <Pressable
            key={r}
            onPress={() => setRange(r)}
            style={[styles.filterBtn, range === r && styles.filterBtnActive]}
          >
            <Text
              style={[styles.filterText, range === r && styles.filterTextActive]}
            >
              {r === 'today' ? 'Today' : r === 'week' ? 'This Week' : 'This Month'}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryVal}>{summary.total}</Text>
          <Text style={styles.summaryLbl}>Collections</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryVal}>{verificationRate}%</Text>
          <Text style={styles.summaryLbl}>Citizen Verified</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadHistory(range, true)}
              colors={[colors.primary]}
            />
          }
          contentContainerStyle={
            items.length === 0 ? styles.emptyContainer : styles.listContainer
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.complaintNum}>{item.complaintNumber}</Text>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor:
                        item.verificationStatus === 'verified'
                          ? colors.successBg
                          : item.verificationStatus === 'disputed'
                          ? colors.dangerBg
                          : colors.warningBg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      {
                        color:
                          item.verificationStatus === 'verified'
                            ? colors.success
                            : item.verificationStatus === 'disputed'
                            ? colors.danger
                            : colors.warning,
                      },
                    ]}
                  >
                    {item.verificationStatus.replace(/_/g, ' ').toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={styles.category}>
                {item.wasteCategory.replace(/_/g, ' ')}
              </Text>
              <Text style={styles.address}>
                {item.address || 'Collection site'}
              </Text>
              <Text style={styles.time}>
                Completed: {new Date(item.completedAt).toLocaleString()}
              </Text>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="time-outline" size={44} color={colors.textMuted} />
              <Text style={styles.emptyText}>{t.noHistory}</Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: colors.background },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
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
  filterBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { fontSize: 13, fontWeight: '800', color: colors.textSecondary },
  filterTextActive: { color: colors.textOnPrimary },
  summaryCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    margin: 16,
    marginBottom: 8,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryVal: { fontSize: 26, fontWeight: '900', color: colors.primary },
  summaryLbl: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginTop: 2 },
  divider: { width: 1, backgroundColor: colors.borderLight },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContainer: { padding: 16, paddingTop: 8 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  complaintNum: { fontSize: 13, fontWeight: '800', color: colors.textMuted },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  category: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
    textTransform: 'capitalize',
  },
  address: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  time: { fontSize: 12, color: colors.textMuted, marginTop: 6 },
  emptyBox: { alignItems: 'center' },
  emptyText: { fontSize: 15, fontWeight: '700', color: colors.textSecondary, marginTop: 10 },
});
