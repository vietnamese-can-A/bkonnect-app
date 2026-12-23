import {
  createContext,
  useContext,
  useState,
  useRef,
  useCallback,
  type PropsWithChildren,
} from 'react';
import type { User } from '@/types/domain';
import { getPost, normalizeItem } from '@/api/posts';
import { getActivity } from '@/api/account';
import * as tokens from '@/services/tokenStore';
import { transition, fromLost, type Action, type Board, type Item } from './workflow';
const empty: Board = { items: [], claims: [] };
function useSession() {
  const generation = useRef(0);
  const [account, setAccount] = useState<User>();
  const [board, setBoard] = useState(empty);
  const [error, setError] = useState('');
  const currentUser: User = account ?? {
    id: '',
    name: '',
    studentId: '',
    email: '',
    faculty: '',
    initials: '',
  };
  const reload = useCallback(async () => {
    if (!account) return;
    setError('');
    const request = generation.current;
    try {
      const feed = await getPost();
      if (request !== generation.current) return;
      setBoard((b) => ({
        ...b,
        items: [...feed, ...b.items.filter((i) => !feed.some((f) => f.id === i.id))],
      }));
    } catch (e) {
      if (request === generation.current) setError((e as Error).message);
    }
  }, [account]);
  function login(user: User) {
    setBoard(empty);
    setAccount(user);
    setError('');
  }
  function logout() {
    generation.current++;
    setAccount(undefined);
    setBoard(empty);
    setError('');
    void Promise.all(['accessToken', 'refreshToken'].map((k) => tokens.deleteItemAsync(k)));
  }
  function act(action: Action) {
    setBoard((b) => transition(b, currentUser, action));
  }
  const merge = useCallback((items: Item[]) => {
    setBoard((b) => ({
      ...b,
      items: [...items, ...b.items.filter((i) => !items.some((o) => o.id === i.id))],
    }));
  }, []);
  const syncClaim = useCallback((claim: Board['claims'][number]) => {
    setBoard((b) => ({
      ...b,
      claims: [claim, ...b.claims.filter((x) => x.id !== claim.id)],
      items:
        claim.status === 'done'
          ? b.items.map((i) =>
              i.id === claim.itemId || i.id === claim.reportId ? { ...i, status: 'RETURNED' } : i,
            )
          : b.items,
    }));
  }, []);
  const activity = useCallback(async () => {
    const request = generation.current;
    const a = await getActivity();
    if (request !== generation.current) return;
    if (a)
      merge([...(a.foundPosts || []).map(normalizeItem), ...(a.lostReports || []).map(fromLost)]);
    if (a?.claims) setBoard((b) => ({ ...b, claims: a.claims ?? [] }));
    return a?.matches ?? [];
  }, [merge]);
  return {
    ...board,
    currentUser,
    isAuthenticated: !!account,
    error,
    reload,
    activity,
    syncClaim,
    merge,
    act,
    login,
    logout,
    getUser: (id: string) => (account?.id === id ? account : undefined),
  };
}
const Context = createContext<ReturnType<typeof useSession> | null>(null);
export function AppStateProvider({ children }: PropsWithChildren) {
  const value = useSession();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAppState() {
  const state = useContext(Context);
  if (!state) throw Error('Missing AppStateProvider');
  return state;
}
