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
import { useAuth } from '../contexts/AuthContext';
import { strings } from '../i18n/strings';
import { colors } from '../theme/colors';
import type { ApiResponse, DriverProfileData } from '../types';

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { logout } = useAuth();
  const t = strings.en;

  const [profile, setProfile] = useState<DriverProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadProfile = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await api.get<ApiResponse<DriverProfileData>>('/driver/profile');
      if (res.data) setProfile(res.data);
    } catch {
      // Keep last known profile if offline
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const confirmLogout = () => {
    Alert.alert('Log Out?', 'You will be signed out of the Collector App.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: () => void logout(),
      },
    ]);
  };

  if (loading && !profile) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.wrapper}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadProfile(true)}
          colors={[colors.primary]}
        />
      }
    >
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(profile?.driver.name || 'D').slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{profile?.driver.name || 'Driver'}</Text>
          <Text style={styles.sub}>{profile?.driver.phone}</Text>
          {profile?.driver.licenseNumber && (
            <Text style={styles.license}>
              License: {profile.driver.licenseNumber}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{profile?.driver.totalCollections ?? 0}</Text>
          <Text style={styles.statLbl}>Total Collections</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>
            {profile?.driver.thisMonthCollections ?? 0}
          </Text>
          <Text style={styles.statLbl}>This Month</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>
            {Number(profile?.driver.rating ?? 5).toFixed(1)} ★
          </Text>
          <Text style={styles.statLbl}>Rating</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{profile?.driver.incentivePoints ?? 0}</Text>
          <Text style={styles.statLbl}>Points</Text>
        </View>
      </View>

      {profile?.unit && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Assigned Collector Unit</Text>
          <Text style={styles.unitTitle}>
            {profile.unit.unitCode} • {profile.unit.unitName}
          </Text>
          <Text style={styles.unitSub}>
            Vehicle: {profile.unit.vehicle.registrationNumber} (
            {profile.unit.vehicle.vehicleType})
          </Text>
          {profile.shift && (
            <Text style={styles.unitSub}>
              Shift: {profile.shift.shiftType} ({profile.shift.startTime} –{' '}
              {profile.shift.endTime})
            </Text>
          )}
          {profile.unit.areas.length > 0 && (
            <View style={styles.areasWrap}>
              {profile.unit.areas.map((area) => (
                <View key={area.id} style={styles.areaChip}>
                  <Text style={styles.areaChipText}>
                    {area.code} • {area.name}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      <Pressable
        onPress={() => navigation.navigate('Settings')}
        style={styles.menuBtn}
      >
        <Ionicons name="settings-outline" size={22} color={colors.text} />
        <Text style={styles.menuBtnText}>App Settings & Server Config</Text>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </Pressable>

      <Pressable onPress={confirmLogout} style={styles.logoutBtn}>
        <Ionicons name="log-out-outline" size={22} color={colors.danger} />
        <Text style={styles.logoutText}>{t.logout}</Text>
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 16, paddingBottom: 36 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 24, fontWeight: '900' },
  name: { fontSize: 20, fontWeight: '900', color: colors.text },
  sub: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  license: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  statBox: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
  },
  statNum: { fontSize: 22, fontWeight: '900', color: colors.primary },
  statLbl: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginTop: 4 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: colors.textMuted, marginBottom: 6 },
  unitTitle: { fontSize: 17, fontWeight: '900', color: colors.text },
  unitSub: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
  areasWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  areaChip: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  areaChipText: { fontSize: 12, fontWeight: '800', color: colors.primary },
  menuBtn: {
    minHeight: 54,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 12,
  },
  menuBtnText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  logoutBtn: {
    minHeight: 54,
    backgroundColor: colors.dangerBg,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  logoutText: { fontSize: 15, fontWeight: '900', color: colors.danger },
});
