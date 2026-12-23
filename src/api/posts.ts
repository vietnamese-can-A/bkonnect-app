import { apiFetch } from '@/services/apiService';
import type { Item } from '@/features/app-state/workflow';
import { Platform } from 'react-native';
type Row = Item & {
  imageUrl?: string;
  holdingStatusText?: string;
  room?: string;
  finder?: { userId: string; fullName: string };
};
export function normalizeItem(i: Row): Item {
  return {
    ...i,
    id: String(i.id),
    finderId: String(i.finderId ?? i.finder?.userId ?? ''),
    finderName: i.finder?.fullName,
    foundAt: i.foundAt || i.createdAt,
    category: i.category || '',
    color: i.color || '',
    campus: i.campus || '',
    building: i.building || '',
    specificLocation: i.specificLocation || i.room || '',
    description: i.description || '',
    imageUri: i.imageUri || i.imageUrl,
    custody: i.custody || i.holdingStatusText || '',
    status: String(i.status) === 'PUBLISHED' ? 'OPEN' : i.status || 'OPEN',
  };
}
export async function getPost() {
  const r = await apiFetch<{ items: Row[] }>('/items/feed');
  if (!r.success || !r.data?.items) throw Error(r.message || 'Không tải được bài đăng.');
  return r.data.items.map(normalizeItem);
}
export async function details(id: string) {
  const r = await apiFetch<Row>('/items/' + encodeURIComponent(id));
  if (!r.success || !r.data) throw Error(r.message || 'Không tải được chi tiết.');
  return normalizeItem(r.data);
}
type Catalog = { campuses: { code: string; buildings: { id: string; name: string }[] }[] };
export async function getCatalog() {
  const r = await apiFetch<Catalog>('/master-data');
  if (!r.success || !r.data?.campuses)
    throw Error(r.message || 'Không tải được danh sách địa điểm.');
  return r.data.campuses;
}
export async function publish(i: Item, buildingId?: string) {
  if (!buildingId) throw Error('Chọn một tòa nhà từ danh sách của trường.');
  let imageUrl = '';
  if (i.imageUri) {
    const body = new FormData();
    if (Platform.OS === 'web') {
      const blob = await (await fetch(i.imageUri)).blob();
      body.append('file', blob, blob.type === 'image/png' ? 'photo.png' : 'photo.jpg');
    } else
      body.append('file', {
        uri: i.imageUri,
        type: i.imageUri.endsWith('.png') ? 'image/png' : 'image/jpeg',
        name: i.imageUri.split('/').pop(),
      } as unknown as Blob);
    const upload = await apiFetch<{ imageUrl: string }>('/upload', { method: 'POST', body });
    if (!upload.success || !upload.data?.imageUrl)
      throw Error(upload.message || 'Tải ảnh thất bại.');
    imageUrl = upload.data.imageUrl;
  }
  const r = await apiFetch<{ itemId: string }>('/items', {
    method: 'POST',
    body: JSON.stringify({
      title: i.title,
      description: i.description,
      room: i.specificLocation,
      imageUrl,
      foundAt: i.foundAt,
      color: i.color,
      campusCode: i.campus.includes('Cơ sở 1') ? 'LTK' : 'DA',
      buildingId,
      categoryCode: /điện tử|Máy tính/.test(i.category)
        ? 'EQUIPMENT'
        : /Ví/.test(i.category)
          ? 'WALLET_BAG'
          : /Giấy/.test(i.category)
            ? 'DOCUMENT'
            : 'OTHER',
      holdingStatus: i.custody.includes('Bảo vệ')
        ? 'KEEPING_BY_SECURITY'
        : i.custody.includes('Đoàn')
          ? 'KEEPING_BY_YOUTH_UNION'
          : 'KEEPING_BY_SELF',
    }),
  });
  if (!r.success || !r.data?.itemId) throw Error(r.message || 'Chưa nhận được mã bài đăng.');
  return { ...i, id: String(r.data.itemId), imageUri: imageUrl };
}
