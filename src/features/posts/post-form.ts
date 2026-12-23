import type { FoundPost, LostReport, SecretField } from '@/types/domain';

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
  const until = localTimeFields(new Date(lost?.lostUntil ?? Date.now()));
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
    secretDescription: found?.secretDescription ?? '',
    // Telling everyone who keeps the item helps an impostor, so a new post hides it unless the finder says otherwise.
    secretFields: found ? found.secretFields ?? [] : ['holdingStatus'] as SecretField[],
    ...localTimeFields(new Date(found?.foundAt ?? lost?.lostAt ?? Date.now())),
    // Only for lost items, when the owner is not sure of the exact time.
    hasRange: !!lost?.lostUntil,
    untilDay: until.day,
    untilTime: until.time,
  };
}

export type PostFields = ReturnType<typeof initialFields>;

// In the order they appear on screen, so the form can go to the first one.
const errorOrder = ['name', 'category', 'campus', 'building', 'room', 'time', 'until', 'custody'] as const;
export type PostErrors = Partial<Record<typeof errorOrder[number], string>>;
export const firstError = (errors: PostErrors) => errorOrder.find(key => errors[key]);

function attempt(read: () => string): { value: string; error?: string } {
  try {
    return { value: read() };
  } catch (reason) {
    return { value: '', error: reason instanceof Error ? reason.message : 'Kiểm tra lại thời gian.' };
  }
}

// Returns every problem at once, or the request body when there is none.
export function buildPostPayload(kind: PostType, input: PostFields, master: MasterData) {
  const lost = kind === 'LOST';
  const category = master.categories.find(option => option.name === input.category);
  const campus = master.campuses.find(option => option.name === input.campus);
  const building = campus?.buildings.find(option => option.name === input.building);
  const custody = master.holdingStatuses.find(option => option.name === input.custody);
  const name = input.name.trim();
  const room = input.room.trim();
  const color = input.color.trim();
  const places = room.split(',').map(place => place.trim()).filter(Boolean);
  const start = attempt(() => parseLocalTime(input.day, input.time));
  const end = lost && input.hasRange ? attempt(() => parseLocalTime(input.untilDay, input.untilTime)) : { value: '' };

  const errors: PostErrors = {};
  if (!name) errors.name = 'Nhập tên đồ vật trước khi đăng.';
  if (!category) errors.category = 'Chọn danh mục phù hợp với đồ vật.';
  if (!campus) errors.campus = 'Chọn cơ sở.';
  else if (!building) errors.building = 'Chọn tòa nhà hoặc khu vực.';
  if (start.error) errors.time = start.error;
  if (end.error) errors.until = end.error;
  else if (end.value && start.value && end.value < start.value) errors.until = 'Thời điểm kết thúc phải sau thời điểm bắt đầu.';
  if (lost && places.length > 29) errors.room = 'Chỉ nhập tối đa 29 địa điểm khác.';
  if (!lost && !room) errors.room = 'Nhập phòng hoặc khu vực cụ thể đã nhặt được đồ.';
  if (!lost && !custody) errors.custody = 'Chọn nơi giữ đồ hiện tại.';
  if (firstError(errors) || !category || !campus || !building) return { errors };

  if (lost) {
    return { errors, payload: {
      itemName: name,
      category: category.name,
      color,
      lostAt: start.value,
      // Empty removes the range when a report is edited.
      lostUntil: end.value,
      campus: campus.name,
      building: building.name,
      possibleLocations: [...new Set([building.name, ...places])],
      privateDescription: input.description.trim(),
    } };
  }
  return { errors, payload: {
    title: name,
    categoryCode: category.code,
    color,
    foundAt: start.value,
    campusCode: campus.code,
    buildingId: building.id,
    room,
    holdingStatus: custody?.code,
    description: input.description.trim(),
    secretDescription: input.secretDescription.trim(),
    secretFields: input.secretFields,
  } };
}
