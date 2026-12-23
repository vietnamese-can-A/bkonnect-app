import type { FoundPost, SecretField } from '@/types/domain';
import { formatDateTime } from '@/utils/date';

export const secretLabels: Record<SecretField, string> = {
  category: 'Danh mục',
  color: 'Màu sắc',
  campus: 'Cơ sở',
  building: 'Tòa nhà hoặc khu vực',
  room: 'Phòng hoặc vị trí cụ thể',
  foundAt: 'Thời gian',
  holdingStatus: 'Nơi giữ đồ',
  image: 'Ảnh',
};

// What a claimant is asked about each detail the finder keeps secret.
export const secretQuestions: Partial<Record<SecretField, string>> = {
  category: 'Đồ của bạn thuộc loại nào?',
  color: 'Đồ của bạn màu gì?',
  campus: 'Bạn mất đồ ở cơ sở nào?',
  building: 'Bạn mất đồ ở tòa nhà hoặc khu vực nào?',
  room: 'Bạn mất đồ ở phòng hoặc vị trí nào?',
  foundAt: 'Bạn mất đồ vào ngày giờ nào?',
};

// The finder's own value, to compare with what claimants wrote.
export function secretValue(post: FoundPost, field: SecretField) {
  const values: Record<SecretField, string> = {
    category: post.category,
    color: post.color,
    campus: post.campus,
    building: post.building,
    room: post.specificLocation,
    foundAt: formatDateTime(post.foundAt),
    holdingStatus: post.custody,
    image: '',
  };
  return values[field];
}
