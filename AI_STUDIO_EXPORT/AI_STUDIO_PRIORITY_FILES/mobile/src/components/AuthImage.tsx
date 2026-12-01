import React, { useEffect, useState } from 'react';
import { Image, type ImageStyle, type StyleProp, View } from 'react-native';
import { getApiBaseUrl, getStoredToken } from '../services/storage';
import { colors } from '../theme/colors';

interface AuthImageProps {
  taskId: string;
  filename: string;
  style?: StyleProp<ImageStyle>;
}

export const AuthImage: React.FC<AuthImageProps> = ({
  taskId,
  filename,
  style,
}) => {
  const [source, setSource] = useState<{
    uri: string;
    headers: Record<string, string>;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    void Promise.all([getApiBaseUrl(), getStoredToken()]).then(
      ([baseUrl, token]) => {
        if (!mounted || !token) return;
        setSource({
          uri: `${baseUrl}/driver/tasks/${encodeURIComponent(
            taskId
          )}/photos/${encodeURIComponent(filename)}`,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      }
    );
    return () => {
      mounted = false;
    };
  }, [taskId, filename]);

  if (!source) {
    return (
      <View
        style={[
          { backgroundColor: colors.surfaceAlt, borderRadius: 10 },
          style as object,
        ]}
      />
    );
  }

  return <Image source={source} style={style} resizeMode="cover" />;
};
