import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import { DEFAULT_API_BASE_URL } from '../config/env';
import { clearAuthStorage, getApiBaseUrl, getStoredToken } from '../services/storage';
import type { ApiResponse } from '../types';

let onUnauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void): void {
  onUnauthorizedHandler = handler;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: DEFAULT_API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const [token, baseUrl] = await Promise.all([getStoredToken(), getApiBaseUrl()]);
    config.baseURL = baseUrl;

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    if (config.data instanceof FormData) {
      config.headers['Content-Type'] = 'multipart/form-data';
    }

    return config;
  },
  (error: AxiosError) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const status = error.response?.status;
    const serverMessage = error.response?.data?.message;

    if (serverMessage) {
      error.message = serverMessage;
    }

    const requestUrl = error.config?.url ?? '';
    if (status === 401 && !requestUrl.includes('/auth/login')) {
      await clearAuthStorage();
      onUnauthorizedHandler?.();
    }

    return Promise.reject(error);
  }
);

export const api = {
  get: async <T>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    const response = await apiClient.get<T>(url, config);
    return response.data;
  },

  post: async <T, D = unknown>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig
  ): Promise<T> => {
    const response = await apiClient.post<T>(url, data, config);
    return response.data;
  },

  patch: async <T, D = unknown>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig
  ): Promise<T> => {
    const response = await apiClient.patch<T>(url, data, config);
    return response.data;
  },
};

export function isNetworkError(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  return !err.response && (err.code === 'ERR_NETWORK' || err.message.includes('Network'));
}
