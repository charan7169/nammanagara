import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { api, isNetworkError } from '../api/client';
import { StatusBanner } from '../components/StatusBanner';
import { useAppState } from '../contexts/AppStateContext';
import { strings } from '../i18n/strings';
import { getCurrentGpsCoordinates } from '../services/locationService';
import { enqueueOfflineAction } from '../services/offlineQueue';
import { colors } from '../theme/colors';

export const CompletionScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { taskId, complaintNumber } = route.params as {
    taskId: string;
    complaintNumber?: string;
  };
  const { settings, refreshQueueCount } = useAppState();
  const t = strings.en;

  const [photo, setPhoto] = useState<{
    uri: string;
    name: string;
    type: string;
  } | null>(null);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(
    null
  );
  const [capturingGps, setCapturingGps] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const captureGps = async () => {
    setCapturingGps(true);
    try {
      const gps = await getCurrentGpsCoordinates(settings.highAccuracyGps);
      if (gps) {
        setCoords({ latitude: gps.latitude, longitude: gps.longitude });
      } else {
        Alert.alert(
          'GPS Unavailable',
          'Please enable location permissions and GPS to record completion coordinates.'
        );
      }
    } finally {
      setCapturingGps(false);
    }
  };

  useEffect(() => {
    void captureGps();
  }, []);

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Camera Permission', 'Camera access is required to capture proof.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.75,
      allowsEditing: false,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPhoto({
        uri: asset.uri,
        name: asset.fileName || `completion_${Date.now()}.jpg`,
        type: asset.mimeType || 'image/jpeg',
      });
    }
  };

  const pickFromGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Gallery Permission', 'Photo library access is required.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.75,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPhoto({
        uri: asset.uri,
        name: asset.fileName || `completion_${Date.now()}.jpg`,
        type: asset.mimeType || 'image/jpeg',
      });
    }
  };

  const handleSubmit = async () => {
    if (!photo) {
      Alert.alert('Photo Required', 'Please capture a completion photograph first.');
      return;
    }
    if (!coords) {
      Alert.alert('GPS Required', 'Please capture GPS coordinates before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('photos', {
        uri: photo.uri,
        name: photo.name,
        type: photo.type,
      } as unknown as Blob);
      formData.append('latitude', String(coords.latitude));
      formData.append('longitude', String(coords.longitude));
      if (notes.trim()) {
        formData.append('notes', notes.trim());
      }

      await api.post(`/driver/tasks/${taskId}/complete`, formData);
      Alert.alert(
        'Collection Submitted',
        'Completion evidence uploaded. Citizen verification has been requested.',
        [{ text: 'OK', onPress: () => navigation.popToTop() }]
      );
    } catch (err) {
      if (isNetworkError(err)) {
        await enqueueOfflineAction(
          'task_complete',
          `complete_${taskId}`,
          {
            taskId,
            photoUri: photo.uri,
            photoName: photo.name,
            photoType: photo.type,
            latitude: coords.latitude,
            longitude: coords.longitude,
            notes: notes.trim() || undefined,
          }
        );
        await refreshQueueCount();
        Alert.alert(
          'Saved Offline',
          'Completion evidence queued locally and will upload automatically when online.',
          [{ text: 'OK', onPress: () => navigation.popToTop() }]
        );
      } else {
        Alert.alert(
          'Submission Failed',
          err instanceof Error ? err.message : 'Could not submit completion.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.wrapper}>
      <StatusBanner />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <Text style={styles.header}>
            Completion Evidence {complaintNumber ? `• ${complaintNumber}` : ''}
          </Text>
          <Text style={styles.subtext}>
            Capture a clear photo of the cleaned area and verify your GPS location.
          </Text>

          {photo ? (
            <View style={styles.previewWrap}>
              <Image source={{ uri: photo.uri }} style={styles.preview} />
              <Pressable onPress={() => setPhoto(null)} style={styles.removePhotoBtn}>
                <Ionicons name="close-circle" size={28} color={colors.danger} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.placeholder}>
              <Ionicons name="camera-outline" size={44} color={colors.textMuted} />
              <Text style={styles.placeholderText}>No photo captured yet</Text>
            </View>
          )}

          <View style={styles.btnRow}>
            <Pressable onPress={() => void takePhoto()} style={styles.cameraBtn}>
              <Ionicons name="camera" size={20} color={colors.textOnPrimary} />
              <Text style={styles.cameraBtnText}>{t.takePhoto}</Text>
            </Pressable>
            <Pressable onPress={() => void pickFromGallery()} style={styles.galleryBtn}>
              <Ionicons name="images-outline" size={20} color={colors.primary} />
              <Text style={styles.galleryBtnText}>{t.chooseFromGallery}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.gpsHeader}>
            <Text style={styles.sectionTitle}>GPS Coordinates</Text>
            <Pressable onPress={() => void captureGps()} disabled={capturingGps}>
              <Text style={styles.refreshText}>
                {capturingGps ? 'Locating...' : t.captureGps}
              </Text>
            </Pressable>
          </View>
          {coords ? (
            <View style={styles.gpsBadge}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={styles.gpsText}>
                {coords.latitude.toFixed(6)}, {coords.longitude.toFixed(6)}
              </Text>
            </View>
          ) : (
            <Text style={styles.gpsMissing}>Waiting for GPS lock...</Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Collection Notes</Text>
          <TextInput
            style={styles.notesInput}
            value={notes}
            onChangeText={setNotes}
            placeholder={t.notesPlaceholder}
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={3}
            maxLength={500}
          />
        </View>

        <Pressable
          onPress={() => void handleSubmit()}
          disabled={submitting}
          style={({ pressed }) => [
            styles.submitBtn,
            submitting && { opacity: 0.7 },
            pressed && { opacity: 0.9 },
          ]}
        >
          {submitting ? (
            <ActivityIndicator color={colors.textOnPrimary} />
          ) : (
            <>
              <Ionicons name="cloud-upload-outline" size={22} color={colors.textOnPrimary} />
              <Text style={styles.submitText}>{t.submitCompletion}</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    </View>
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
  header: { fontSize: 18, fontWeight: '900', color: colors.text },
  subtext: { fontSize: 13, color: colors.textSecondary, marginTop: 4, marginBottom: 14 },
  previewWrap: { position: 'relative', marginBottom: 12 },
  preview: { width: '100%', height: 220, borderRadius: 12 },
  removePhotoBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#fff',
    borderRadius: 14,
  },
  placeholder: {
    height: 180,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    backgroundColor: colors.background,
  },
  placeholderText: { marginTop: 8, color: colors.textMuted, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 10 },
  cameraBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 10,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cameraBtnText: { color: colors.textOnPrimary, fontSize: 14, fontWeight: '800' },
  galleryBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  galleryBtnText: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  gpsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  refreshText: { fontSize: 13, fontWeight: '800', color: colors.primary },
  gpsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.successBg,
    padding: 10,
    borderRadius: 8,
  },
  gpsText: { fontSize: 14, fontWeight: '800', color: colors.success },
  gpsMissing: { fontSize: 14, color: colors.warning, fontWeight: '700' },
  notesInput: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    minHeight: 86,
    textAlignVertical: 'top',
    fontSize: 15,
    color: colors.text,
    marginTop: 8,
  },
  submitBtn: {
    minHeight: 58,
    borderRadius: 14,
    backgroundColor: colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    elevation: 2,
  },
  submitText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
