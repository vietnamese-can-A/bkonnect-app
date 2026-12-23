// Pure HTTP/session layer. It is also exercised against Express in backend/test/client.test.js.
export type Account = {
  id: string; fullName: string; email: string; studentId: string;
  verified: boolean; requiresVerification: boolean;
};
export type Tokens = { accessToken: string; refreshToken: string };
type Session = Tokens & { user: Account; verificationSent?: boolean };
type Store = { load(): Promise<Tokens | null>; save(tokens: Tokens | null): Promise<void> };
type Options = {
  requiresAuth?: boolean; method?: string; body?: unknown; timeout?: number;
};
type Photo = Blob & { readonly name: string };
export type Result<T> = {
  success: boolean; data?: T; message?: string; statusCode: number;
};
const expired = 'Phiên đã hết hạn. Hãy đăng nhập lại.';

export function createClient(base: string, storage: Store) {
  let tokens: Tokens | null = null;
  let persistent = false;
  let epoch = 0;
  let renewing: Promise<Result<Session>> | null = null;
  let onExpire = () => {};
  let writes = Promise.resolve();

  function persist(next: Tokens | null) {
    const write = writes.then(() => storage.save(next));
    writes = write.catch(() => {});
    return write;
  }

  async function send<T>(path: string, options: Options, token?: string): Promise<Result<T>> {
    if (!base) return { success: false, statusCode: 0, message: 'Cần cấu hình EXPO_PUBLIC_API_URL cho ứng dụng.' };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeout ?? 15000);
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      let body: string | FormData | undefined;
      if (options.body instanceof FormData) body = options.body;
      else if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      }
      const response = await fetch(base + path, {
        method: options.method ?? 'GET', headers, body, signal: controller.signal,
      });
      if (response.status === 204) return { success: true, statusCode: 204 };
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success) return {
        success: false, statusCode: response.status, message: json?.message ?? 'Máy chủ trả về dữ liệu không hợp lệ.',
      };
      return { success: true, statusCode: response.status, data: json.data };
    } catch {
      return { success: false, statusCode: 0, message: controller.signal.aborted
        ? 'Máy chủ phản hồi chậm. Vui lòng thử lại.'
        : 'Không kết nối được với BKonnect. Kiểm tra mạng và địa chỉ API.' };
    } finally { clearTimeout(timeout); }
  }

  async function clear() {
    epoch++;
    tokens = null;
    persistent = false;
    renewing = null;
    onExpire();
    await persist(null);
  }

  async function renew(previous: Tokens, version: number) {
    const result = await send<Session>('/auth/refresh-token', {
      method: 'POST', body: { refreshToken: previous.refreshToken },
    });
    if (epoch !== version) return result;
    if (result.data?.accessToken && result.data.refreshToken) {
      tokens = { accessToken: result.data.accessToken, refreshToken: result.data.refreshToken };
      if (persistent) await persist(tokens);
    } else if (result.statusCode === 401) await clear();
    return result;
  }

  async function apiFetch<T = unknown>(path: string, options: Options = {}): Promise<Result<T>> {
    if (options.requiresAuth === false) return send<T>(path, options);
    const version = epoch;
    const previous = tokens;
    const stale = { success: false, statusCode: 401, message: expired };
    if (!previous) return stale;
    let result = await send<T>(path, options, previous.accessToken);
    if (version !== epoch) return stale;
    if (result.statusCode !== 401) return result;
    // A burst of requests must share one token rotation. Never replay a request as another user.
    if (tokens === previous) {
      renewing ??= renew(previous, version).finally(() => {
        if (version === epoch) renewing = null;
      });
      const rotation = await renewing;
      if (!rotation.data) return { success: false, message: rotation.message, statusCode: rotation.statusCode };
    }
    if (version !== epoch || !tokens) return stale;
    result = await send<T>(path, options, tokens.accessToken);
    if (version !== epoch) return stale;
    if (result.statusCode === 401) await clear();
    return result;
  }

  async function required<T>(path: string, options: Options) {
    const response = await apiFetch<T>(path, options);
    if (!response.success || !response.data) throw new Error(response.message || 'Yêu cầu thất bại.');
    return response.data;
  }

  async function authenticate(path: 'login' | 'register', body: object, remember: boolean) {
    const session = await required<Session>('/auth/' + path, { method: 'POST', body, requiresAuth: false });
    if (!session.user?.id || !session.accessToken || !session.refreshToken) throw new Error('Phiên không hợp lệ.');
    epoch++;
    const next = { accessToken: session.accessToken, refreshToken: session.refreshToken };
    await persist(remember ? next : null);
    persistent = remember;
    tokens = next;
    return { ...session.user, mailFailed: session.verificationSent === false };
  }

  async function sendPhoto<T>(path: string, file: Photo) {
    if (file.size > 10 * 1024 * 1024) throw new Error('Ảnh vượt quá 10 MiB. Hãy chọn ảnh nhỏ hơn.');
    const form = new FormData();
    form.append('file', file);
    const result = await apiFetch<T>(path, {
      method: 'POST', body: form, timeout: 45000,
    });
    if (result.statusCode === 0) {
      throw new Error('Không tải được ảnh lên. Hãy kiểm tra kết nối, chọn lại ảnh hoặc gỡ ảnh rồi gửi.');
    }
    if (!result.data) throw new Error(result.message || 'Không thể tải ảnh lên.');
    return result.data;
  }

  // Anyone with the returned URL can open the photo of a post.
  const uploadPhoto = async (file: Photo) => (await sendPhoto<{ imageUrl: string }>('/upload', file)).imageUrl;
  // A claim photo has no public URL. Send the returned name with the claim.
  const uploadClaimPhoto = async (file: Photo) =>
    (await sendPhoto<{ proofPhoto: string }>('/claim-photos', file)).proofPhoto;

  async function restore() {
    if (!tokens) {
      await writes;
      tokens = await storage.load();
      persistent = !!tokens;
    }
    if (!tokens) return null;
    const result = await apiFetch<Account>('/auth/me');
    if (result.statusCode === 401) return null;
    if (!result.data) throw new Error(result.message || 'Chưa thể khôi phục phiên.');
    return result.data;
  }

  async function logout() {
    try {
      if (tokens) await apiFetch('/auth/logout', { method: 'POST', timeout: 5000 });
    } finally {
      await clear();
    }
  }
  return {
    apiFetch, authenticate, uploadPhoto, uploadClaimPhoto, restore, logout, clear,
    onExpired(listener: () => void) { onExpire = listener; },
    async code(action: 'verify-email' | 'resend-verification' | 'forgot-password' | 'reset-password', body: object) {
      await required('/auth/' + action, { method: 'POST', body, requiresAuth: false });
    },
  };
}
