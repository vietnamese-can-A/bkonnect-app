import type { FoundPost, LostReport } from '@/types/domain';

type Choice = { code: string; name: string };
export type MasterData = {
  categories: Choice[];
  campuses: (Choice & { buildings: { id: string; name: string }[] })[];
  holdingStatuses: Choice[];
};
export type PostType = 'FOUND' | 'LOST';

const pad = (number: number) => String(number).padStart(2, '0');

export function localTimeFields(date: Date) {
  return {
    day: [pad(date.getDate()), pad(date.getMonth() + 1), date.getFullYear()].join('/'),
    time: [pad(date.getHours()), pad(date.getMinutes())].join(':'),
  };
}

export function maskTimeField(text: string, isDay: boolean) {
  const digits = text.replace(/\D/g, '').slice(0, isDay ? 8 : 4);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join(isDay ? '/' : ':');
}

function parseLocalTime(day: string, time: string) {
  const [date, month, year] = day.split('/').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const value = new Date(year, month - 1, date, hours, minutes);
  const formatted = localTimeFields(value);
  // JS normally rolls 31/02 into March. Round-trip the fields to catch invalid calendar values.
  if (formatted.day !== day || formatted.time !== time || !Number.isFinite(value.getTime())) {
    throw new Error('Kiểm tra lại ngày (ngày/tháng/năm) và giờ (giờ:phút).');
  }
  if (value.getTime() > Date.now()) throw new Error('Vui lòng chọn thời điểm đã xảy ra.');
  return value.toISOString();
}

export function initialFields(post?: FoundPost | LostReport) {
  const found = post && 'foundAt' in post ? post : undefined;
  const lost = post && 'lostAt' in post ? post : undefined;
  const building = post?.building ?? lost?.possibleLocations[0] ?? '';
  const alternatives = lost?.possibleLocations.filter(place => place !== building && place !== post?.campus);
  return {
    name: found?.title ?? lost?.itemName ?? '',
    category: post?.category ?? '',
    color: post?.color ?? '',
    campus: post?.campus ?? '',
    building,
    room: found?.specificLocation ?? alternatives?.join(', ') ?? '',
    description: found?.description ?? lost?.privateDescription ?? '',
    custody: found?.custody ?? '',
    imageUri: post?.imageUri ?? '',
    ...localTimeFields(new Date(found?.foundAt ?? lost?.lostAt ?? Date.now())),
  };
}

export type PostFields = ReturnType<typeof initialFields>;

export function buildPostPayload(kind: PostType, input: PostFields, master: MasterData) {
  const category = master.categories.find(option => option.name === input.category);
  const campus = master.campuses.find(option => option.name === input.campus);
  const building = campus?.buildings.find(option => option.name === input.building);
  const name = input.name.trim();
  const room = input.room.trim();
  if (!name) throw new Error('Nhập tên đồ vật trước khi đăng.');
  if (!category) throw new Error('Chọn danh mục phù hợp với đồ vật.');
  if (!campus || !building) throw new Error('Chọn cơ sở và tòa nhà.');
  const timestamp = parseLocalTime(input.day, input.time);
  const color = input.color.trim();
  if (kind === 'LOST') {
    const places = room.split(',').map(place => place.trim()).filter(Boolean);
    const possibleLocations = [...new Set([building.name, ...places])];
    if (possibleLocations.length > 30) throw new Error('Chỉ nhập tối đa 30 địa điểm.');
    return {
      itemName: name,
      category: category.name,
      color,
      lostAt: timestamp,
      campus: campus.name,
      building: building.name,
      possibleLocations,
      privateDescription: input.description.trim(),
    };
  }
  const custody = master.holdingStatuses.find(option => option.name === input.custody);
  if (!room) throw new Error('Nhập phòng hoặc khu vực cụ thể đã nhặt được đồ.');
  if (!custody) throw new Error('Chọn nơi giữ đồ hiện tại.');
  return {
    title: name,
    categoryCode: category.code,
    color,
    foundAt: timestamp,
    campusCode: campus.code,
    buildingId: building.id,
    room,
    holdingStatus: custody.code,
    description: input.description.trim(),
  };
}
