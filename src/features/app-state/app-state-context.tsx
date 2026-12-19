import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { apiFetch, client } from '@/services/apiService';
import type { Account } from '@/services/client';
import type { Activities, User } from '@/types/domain';

const empty: Activities = { lostReports: [], foundPosts: [], matchedFoundPosts: [], matches: [], claims: [] };
type Registration = { fullName: string; studentId: string; email: string; password: string };
type AuthState = {
  user: User | null;
  pendingEmail: string | null;
  mailFailed: boolean;
  initializing: boolean;
  restoreError: string;
  retry: () => void;
  logout: () => Promise<void>;
  login: (identifier: string, password: string, remember: boolean) => Promise<void>;
  register: (data: Registration) => Promise<void>;
  verify: (code: string) => Promise<void>;
};
type ActivityState = Activities & {
  currentUser: User;
  activityError: string;
  activityLoading: boolean;
  refreshActivities: () => Promise<void>;
  markMatchRead: (id: string) => Promise<void>;
  dismissMatch: (id: string) => Promise<void>;
};
const AuthContext = createContext<AuthState | null>(null);
const ActivityContext = createContext<ActivityState | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('Missing AuthProvider');
  return auth;
}

export function useAppState() {
  const activity = useContext(ActivityContext);
  if (!activity) throw new Error('Missing ActivityProvider');
  return activity;
}

function toUser(account: Account): User {
  const initials = account.fullName.trim().split(/\s+/).slice(-2).map(word => word.charAt(0)).join('').toUpperCase();
  return { id: account.id, name: account.fullName, email: account.email, studentId: account.studentId,
    verified: account.verified, faculty: '', initials };
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [account, setAccount] = useState<(Account & { mailFailed?: boolean }) | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [restoreError, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    client.onExpired(() => { if (active) { setAccount(null); setError(''); } });
    void client.restore()
      .then(value => { if (active) setAccount(value); })
      .catch(error => { if (active) setError(error.message || 'Chưa đọc được phiên đăng nhập.'); })
      .finally(() => { if (active) setInitializing(false); });
    return () => { active = false; };
  }, [attempt]);

  const auth: AuthState = {
    user: account && !account.requiresVerification ? toUser(account) : null,
    pendingEmail: account?.requiresVerification ? account.email : null,
    mailFailed: !!account?.mailFailed,
    initializing, restoreError,
    retry() { setInitializing(true); setError(''); setAttempt(v => v + 1); },
    async login(identifier, password, remember) {
      setAccount(await client.authenticate('login', { identifier: identifier.trim(), password, remember }, remember));
    },
    async register(data) { setAccount(await client.authenticate('register', data, false)); },
    async verify(code) {
      if (!account) return;
      await client.code('verify-email', { email: account.email, code: code.trim() });
      setAccount(await client.restore());
    },
    async logout() { await client.logout(); },
  };
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

// Mounted only inside protected routes, keyed by user so private state never crosses accounts.
export function ActivityProvider({ user, children }: PropsWithChildren<{ user: User }>) {
  const [items, setItems] = useState(empty);
  const [activityError, setError] = useState('');
  const [activityLoading, setLoading] = useState(true);
  const sequence = useRef(0);
  const refreshActivities = useCallback(async () => {
    const id = ++sequence.current;
    setLoading(true);
    const response = await apiFetch<Activities>('/user/activities');
    if (id !== sequence.current) return;
    if (response.data) {
      setItems(response.data);
      setError('');
    } else setError(response.message || 'Chưa tải được hoạt động.');
    setLoading(false);
  }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refreshActivities();
    });
    return () => subscription.remove();
  }, [refreshActivities]);

  const update = useCallback(async (id: string, action: 'read' | 'dismiss') => {
    const result = await apiFetch('/matches/' + encodeURIComponent(id) + '/' + action, { method: 'POST' });
    if (!result.success) {
      if (action === 'dismiss') throw new Error(result.message || 'Chưa thể bỏ qua gợi ý.');
      return;
    }
    setItems(previous => ({ ...previous, matches: previous.matches.map(m =>
      m.id !== id ? m : { ...m, isRead: true, status: action === 'dismiss' ? 'DISMISSED' : m.status }) }));
  }, []);
  const markMatchRead = useCallback((id: string) => update(id, 'read'), [update]);
  const dismissMatch = useCallback((id: string) => update(id, 'dismiss'), [update]);
  return (
    <ActivityContext.Provider value={{ ...items, currentUser: user, activityLoading, activityError,
      refreshActivities, markMatchRead, dismissMatch }}>
      {children}
    </ActivityContext.Provider>
  );
}


export function useActivityRefresh() {
  const { refreshActivities } = useAppState();
  useFocusEffect(useCallback(() => {
    void refreshActivities();
  }, [refreshActivities]));
}
