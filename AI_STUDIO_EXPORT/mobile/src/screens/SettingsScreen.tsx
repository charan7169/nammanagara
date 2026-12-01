import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { useAppState } from '../contexts/AppStateContext';
import { colors } from '../theme/colors';

export const SettingsScreen: React.FC = () => {
  const { settings, updateSettings, pendingSyncCount, syncNow, isSyncing } =
    useAppState();
  const [serverUrl, setServerUrl] = useState(settings.serverBaseUrl);

  const handleSaveUrl = async () => {
    if (!serverUrl.trim().startsWith('http')) {
      Alert.alert('Invalid URL', 'Server URL must start with http:// or https://');
      return;
    }
    await updateSettings({ serverBaseUrl: serverUrl.trim() });
    Alert.alert('Saved', 'Backend API URL updated.');
  };

  return (
    <ScrollView style={styles.wrapper} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>GPS & Tracking</Text>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>High-Accuracy GPS</Text>
            <Text style={styles.desc}>
              Uses fine satellite GPS while on duty (recommended for field routes)
            </Text>
          </View>
          <Switch
            value={settings.highAccuracyGps}
            onValueChange={(val) => void updateSettings({ highAccuracyGps: val })}
            trackColor={{ true: colors.primaryLight, false: colors.border }}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Task Assignment Alerts</Text>
            <Text style={styles.desc}>
              Show instant local alerts when a new complaint is assigned
            </Text>
          </View>
          <Switch
            value={settings.notificationsEnabled}
            onValueChange={(val) =>
              void updateSettings({ notificationsEnabled: val })
            }
            trackColor={{ true: colors.primaryLight, false: colors.border }}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Offline Synchronization</Text>
        <Text style={styles.desc}>
          Pending queued updates: {pendingSyncCount}
        </Text>
        <Pressable
          onPress={() => void syncNow()}
          disabled={isSyncing}
          style={styles.btn}
        >
          <Text style={styles.btnText}>
            {isSyncing ? 'SYNCING...' : 'SYNC NOW'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Backend Server Connection</Text>
        <TextInput
          style={styles.input}
          value={serverUrl}
          onChangeText={setServerUrl}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable onPress={() => void handleSaveUrl()} style={styles.btn}>
          <Text style={styles.btnText}>SAVE SERVER URL</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Application Info</Text>
        <Text style={styles.desc}>
          Namma Nagara Collector App • v{Constants.expoConfig?.version ?? '1.0.0'}
        </Text>
        <Text style={styles.desc}>Package: com.nammanagara.collector</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: colors.background },
  container: { padding: 16, paddingBottom: 36 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: colors.textMuted,
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { fontSize: 16, fontWeight: '800', color: colors.text },
  desc: { fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  input: {
    minHeight: 48,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: colors.text,
    marginBottom: 10,
  },
  btn: {
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  btnText: { color: colors.textOnPrimary, fontSize: 14, fontWeight: '800' },
});
