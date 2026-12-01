import React, { useEffect, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useRoute } from '@react-navigation/native';
import { useAppState } from '../contexts/AppStateContext';
import { strings } from '../i18n/strings';
import { getCurrentGpsCoordinates } from '../services/locationService';
import { colors } from '../theme/colors';

interface NavigationParams {
  taskId?: string;
  complaintNumber?: string;
  latitude: number;
  longitude: number;
  address?: string | null;
}

export const NavigationScreen: React.FC = () => {
  const route = useRoute<any>();
  const params = (route.params ?? {
    latitude: 12.9716,
    longitude: 77.5946,
    complaintNumber: 'Task Location',
  }) as NavigationParams;

  const { settings } = useAppState();
  const t = strings.en;

  const [currentLocation, setCurrentLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  useEffect(() => {
    void getCurrentGpsCoordinates(settings.highAccuracyGps).then((coords) => {
      if (coords) {
        setCurrentLocation({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
      }
    });
  }, [settings.highAccuracyGps]);

  const openExternalMaps = async () => {
    const dest = `${params.latitude},${params.longitude}`;
    const androidUrl = `google.navigation:q=${dest}`;
    const webUrl = `https://www.google.com/maps/dir/?api=1&destination=${dest}`;

    if (Platform.OS === 'android') {
      const canOpen = await Linking.canOpenURL(androidUrl);
      if (canOpen) {
        await Linking.openURL(androidUrl);
        return;
      }
    }
    await Linking.openURL(webUrl);
  };

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        showsUserLocation
        showsMyLocationButton
        initialRegion={{
          latitude: params.latitude,
          longitude: params.longitude,
          latitudeDelta: 0.025,
          longitudeDelta: 0.025,
        }}
      >
        <Marker
          coordinate={{
            latitude: params.latitude,
            longitude: params.longitude,
          }}
          title={params.complaintNumber || 'Collection Site'}
          description={params.address || 'Reported waste location'}
          pinColor={colors.danger}
        />

        {currentLocation && (
          <>
            <Marker
              coordinate={currentLocation}
              title="Your Collector Unit"
              pinColor={colors.primary}
            />
            <Polyline
              coordinates={[
                currentLocation,
                { latitude: params.latitude, longitude: params.longitude },
              ]}
              strokeColor={colors.primary}
              strokeWidth={4}
            />
          </>
        )}
      </MapView>

      <View style={styles.bottomSheet}>
        <Text style={styles.complaintNum}>
          {params.complaintNumber || 'Collection Destination'}
        </Text>
        <Text style={styles.address} numberOfLines={2}>
          {params.address || `${params.latitude.toFixed(5)}, ${params.longitude.toFixed(5)}`}
        </Text>

        <Pressable
          onPress={() => void openExternalMaps()}
          style={({ pressed }) => [
            styles.mapsBtn,
            pressed && { opacity: 0.9 },
          ]}
        >
          <Ionicons name="navigate" size={22} color={colors.textOnPrimary} />
          <Text style={styles.mapsBtnText}>{t.openGoogleMaps}</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  map: { flex: 1 },
  bottomSheet: {
    backgroundColor: colors.surface,
    padding: 18,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    elevation: 6,
  },
  complaintNum: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.text,
  },
  address: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 4,
    marginBottom: 14,
  },
  mapsBtn: {
    minHeight: 54,
    borderRadius: 12,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  mapsBtnText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
});
