import type { FoundPost, LostReport, User } from '@/types/domain';
import { calculateMatch, MATCH_THRESHOLD } from '@/features/matches/calculate-match';

export type Item = FoundPost & {
  lost?: boolean;
  localOnly?: boolean;
  closed?: boolean;
  locations?: string[];
  finderName?: string;
};
export type Claim = {
  requesterName?: string;
  id: string;
  itemId: string;
  reportId?: string;
  by: string;
  note: string;
  image?: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'done';
  given?: boolean;
  received?: boolean;
};
export type Board = { items: Item[]; claims: Claim[] };
export type Action =
  | { type: 'save'; item: Item }
  | { type: 'close' | 'reopen'; id: string }
  | { type: 'request'; claim: Claim }
  | { type: 'accept' | 'reject' | 'confirm' | 'cancel'; id: string };

export function fromLost(r: LostReport): Item {
  const campus = r.possibleLocations.find((l) => l.startsWith('Cơ sở')) || '';
  const locations = r.possibleLocations.filter((l) => l !== campus);
  return {
    lost: true,
    id: r.id,
    finderId: r.ownerId,
    title: r.itemName,
    category: r.category,
    color: r.color,
    description: '',
    campus,
    locations,
    building: locations[0] || '',
    specificLocation: '',
    foundAt: r.lostAt,
    createdAt: r.createdAt,
    custody: '',
    status: r.status === 'RECOVERED' ? 'RETURNED' : 'OPEN',
  };
}
export const open = (a: Item) => !a.closed && a.status === 'OPEN';
export function suggestions(report: Item, items: Item[]) {
  const r: LostReport = {
    id: report.id,
    ownerId: report.finderId,
    itemName: report.title,
    category: report.category,
    color: report.color,
    privateDescription: '',
    possibleLocations: report.locations || [report.building],
    lostAt: report.foundAt,
    status: 'SEARCHING',
    createdAt: report.createdAt,
  };
  return items
    .filter(
      (i) =>
        !i.lost &&
        open(i) &&
        i.finderId !== r.ownerId &&
        (!report.campus ||
          i.campus.split(' (')[0].split(' -')[0] === report.campus.split(' (')[0].split(' -')[0]),
    )
    .map((item) => ({ item, ...calculateMatch(r, item) }))
    .filter((m) => m.score >= MATCH_THRESHOLD)
    .sort((a, b) => b.score - a.score);
}
export const involves = (c: Claim, id: string) => c.itemId === id || c.reportId === id;
export const busy = (board: Board, id: string) =>
  board.claims.some((c) => involves(c, id) && c.status === 'accepted');
export function transition(board: Board, actor: User, action: Action): Board {
  const { items, claims } = board;
  const uid = actor.id;
  const find = (id: string) => items.find((i) => i.id === id);
  if (action.type === 'save') {
    const i = action.item,
      old = find(i.id);
    if (i.finderId !== uid || busy(board, i.id) || (old && (!open(old) || old.finderId !== uid)))
      return board;
    return { ...board, items: [i, ...items.filter((o) => o.id !== i.id)] };
  }
  if (action.type === 'close' || action.type === 'reopen') {
    const i = find(action.id);
    if (!i || i.finderId !== uid || busy(board, i.id) || i.status !== 'OPEN') return board;
    return {
      items: items.map((o) => (o === i ? { ...o, closed: action.type === 'close' } : o)),
      claims: claims.map((c) =>
        involves(c, i.id) && c.status === 'pending' ? { ...c, status: 'cancelled' } : c,
      ),
    };
  }
  if (action.type === 'request') {
    const c = action.claim,
      i = find(c.itemId),
      r = c.reportId && find(c.reportId);
    if (
      !i ||
      !open(i) ||
      i.lost ||
      i.finderId === uid ||
      c.by !== uid ||
      !c.note.trim() ||
      busy(board, i.id) ||
      (c.reportId && (!r || !r.lost || r.finderId !== uid || !open(r) || busy(board, r.id))) ||
      claims.some((o) => o.itemId === i.id && o.by === uid && o.status === 'pending')
    )
      return board;
    return { ...board, claims: [{ ...c, status: 'pending' }, ...claims] };
  }
  const c = claims.find((o) => o.id === action.id);
  if (!c) return board;
  const i = find(c.itemId);
  if (!i || !open(i)) return board;
  const finder = i.finderId === uid;
  if (!finder && uid !== c.by) return board;
  const change = (patch: Partial<Claim>) => ({
    ...board,
    claims: claims.map((o) => (o === c ? { ...o, ...patch } : o)),
  });
  if (action.type === 'accept' || action.type === 'reject') {
    if (
      !finder ||
      c.status !== 'pending' ||
      busy(board, i.id) ||
      (c.reportId && busy(board, c.reportId))
    )
      return board;
    return change({ status: action.type === 'accept' ? 'accepted' : 'rejected' });
  }
  if (c.status !== 'accepted') return board;
  if (action.type === 'cancel') return change({ status: 'cancelled' });
  if (action.type !== 'confirm') return board;
  const next = { ...c, ...(finder ? { given: true } : { received: true }) };
  if (!next.received || !next.given) return change(next);
  return {
    items: items.map((o) => (involves(c, o.id) ? { ...o, status: 'RETURNED' } : o)),
    claims: claims.map((o) =>
      o === c
        ? { ...next, status: 'done' }
        : o.status === 'pending' && (o.itemId === i.id || (c.reportId && o.reportId === c.reportId))
          ? { ...o, status: 'cancelled' }
          : o,
    ),
  };
}

export function statusLabel(claim: Claim) {
  if (claim.status === 'accepted')
    return claim.given
      ? 'Đã giao · Chờ xác nhận nhận đồ'
      : claim.received
        ? 'Đã nhận · Chờ xác nhận giao đồ'
        : 'Đã chấp nhận · Liên hệ';
  return {
    pending: 'Đang chờ duyệt',
    done: 'Đã trao trả',
    cancelled: 'Yêu cầu đã hủy',
    rejected: 'Yêu cầu bị từ chối',
  }[claim.status];
}
