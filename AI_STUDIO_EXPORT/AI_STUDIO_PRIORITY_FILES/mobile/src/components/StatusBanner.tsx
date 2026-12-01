import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppState } from '../contexts/AppStateContext';
import { colors } from '../theme/colors';

export const StatusBanner: React.FC = () => {
  const { isOnline, pendingSyncCount, isSyncing, syncNow } = useAppState();

  if (isOnline && pendingSyncCount === 0 && !isSyncing) {
    return null;
  }

  return (
    <View
      style={[
        styles.banner,
        !isOnline ? styles.offline : styles.syncing,
      ]}
    >
      <View style={styles.row}>
        <Ionicons
          name={!isOnline ? 'cloud-offline-outline' : 'sync-outline'}
          size={18}
          color={!isOnline ? colors.warning : colors.info}
        />
        <Text
          style={[
            styles.text,
            { color: !isOnline ? colors.warning : colors.info },
          ]}
        >
          {!isOnline
            ? `Offline Mode • ${pendingSyncCount} queued`
            : isSyncing
            ? 'Syncing queued updates...'
            : `${pendingSyncCount} update(s) ready to sync`}
        </Text>
      </View>
      {isOnline && pendingSyncCount > 0 && !isSyncing && (
        <Pressable onPress={() => void syncNow()} style={styles.syncButton}>
          <Text style={styles.syncButtonText}>SYNC</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  offline: {
    backgroundColor: colors.warningBg,
  },
  syncing: {
    backgroundColor: colors.infoBg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
  },
  syncButton: {
    backgroundColor: colors.info,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  syncButtonText: {
    color: colors.textOnPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
});
