import { apiFetch } from '@/services/apiService';
import type { Claim } from '@/features/app-state/workflow';

export type Meeting = { id: string; by: string; place: string; at: string; accepted: boolean };
export type Conversation = {
  claim: Claim;
  peer: { id: string; name: string; email?: string; faculty?: string };
  messages: { id: string; senderId: string; text: string; createdAt: string }[];
  meeting?: Meeting;
};
export type Update =
  | { type: 'message'; text: string }
  | { type: 'propose'; place: string; at: string }
  | { type: 'agree'; meetingId: string }
  | { type: 'confirm' | 'cancel' };

// Proposed backend contract. The server identifies the sender from the access token.
export async function conversation(id: string, update?: Update) {
  const result = await apiFetch<Conversation>(
    '/claims/' + encodeURIComponent(id) + '/handover',
    update ? { method: 'POST', body: JSON.stringify(update) } : {},
  );
  const data = result.data;
  if (!result.success || data?.claim?.id !== id || !data?.peer?.id || !Array.isArray(data.messages))
    throw Error(result.message || 'Không tải được cuộc trò chuyện.');
  return data;
}
export async function review(id: string, decision: 'accept' | 'reject') {
  const r = await apiFetch<Claim>('/claims/' + encodeURIComponent(id) + '/review', {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
  if (!r.success || r.data?.id !== id) throw Error(r.message || 'Không cập nhật được yêu cầu.');
  return r.data;
}
