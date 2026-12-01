import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  apiBaseUrl?: string;
  socketUrl?: string;
};

export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  extra.apiBaseUrl ||
  'http://10.0.2.2:5000/api/v1';

export function deriveSocketUrl(apiBaseUrl: string): string {
  return apiBaseUrl.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
}
