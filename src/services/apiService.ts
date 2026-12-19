import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { createClient, type Tokens } from './client';

function apiBase() {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.username || url.password || url.search || url.hash) return '';
      if (url.protocol !== 'https:' && !(__DEV__ && url.protocol === 'http:')) return '';
      return configured.endsWith('/api/v1') ? configured : configured + '/api/v1';
    } catch { return ''; }
  }
  // Never ship a production build that silently sends credentials to a development host.
  if (!__DEV__) return '';
  const web = Platform.OS === 'web';
  const hostname = web
    ? (typeof window !== 'undefined' ? window.location.hostname : 'localhost')
    : Constants.expoConfig?.hostUri?.split(':')[0];
  const local = !hostname || ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  const host = local ? (Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1') : hostname;
  if (!host || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)\d{1,3}(\.\d{1,3}){1,2}$/.test(host)) return '';
  return 'http://' + host + ':3000/api/v1';
}

export const API_BASE_URL = apiBase();
const key = 'bkonnect.session.v1';
const native = Platform.OS !== 'web';

// Web sessions stay in memory. Bind a remembered native session to a single API deployment.
export const client = createClient(API_BASE_URL, {
  async load() {
    if (!native || !(await SecureStore.isAvailableAsync())) return null;
    const raw = await SecureStore.getItemAsync(key);
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw);
      if (saved.base === API_BASE_URL && saved.accessToken && saved.refreshToken) return saved as Tokens;
    } catch { /* Discard obsolete data. */ }
    await SecureStore.deleteItemAsync(key);
    return null;
  },
  async save(session) {
    if (!native) return;
    if (!(await SecureStore.isAvailableAsync())) {
      if (session) throw new Error('Thiết bị chưa hỗ trợ lưu phiên an toàn. Hãy tắt ghi nhớ.');
      return;
    }
    if (session) await SecureStore.setItemAsync(key, JSON.stringify({ ...session, base: API_BASE_URL }));
    else await SecureStore.deleteItemAsync(key);
  },
});
export const apiFetch = client.apiFetch;
