import { useState, useEffect } from 'react';
import { Image, View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, Check, MapPin, Package, CheckCircle2 } from 'lucide-react-native';
import { Screen, goBack, T, s, Button, Chip, Section, Notice, Field } from '@/components/ui';
import { ImagePickerField } from '@/components/image-picker-field';
import { useAppState } from '@/features/app-state/app-state-context';
import { busy, open, type Item } from '@/features/app-state/workflow';
import { publish, getCatalog } from '@/api/posts';
import { colors as c } from '@/constants/theme';
import { getFoundPostImageSource } from '@/features/posts/found-post-images';
import { formatDateTime } from '@/utils/date';
const campuses = ['Cơ sở 1 (Lý Thường Kiệt)', 'Cơ sở 2 (Dĩ An)'];
const sites = [
  ['Tòa A1', 'Tòa B1', 'Tòa B6', 'Thư viện A2', 'Căn tin C6', 'Hội trường A5'],
  ['Tòa H1', 'Tòa H2', 'Tòa H3', 'Tòa H6', 'Thư viện', 'Căn tin', 'Sân thể thao'],
];
const colors: Record<string, string> = {
  Đen: '#101a2c',
  Xám: '#cdd7e1',
  'Xanh dương': '#083e76',
  Trắng: '#fff',
  Đỏ: '#be1b1b',
  Vàng: '#fbb921',
  'Xanh lá': '#009968',
  Khác: '#e3eaf3',
};
const categories = [
  'Điện tử',
  'Máy tính',
  'Giấy tờ / Thẻ',
  'Ví & Ba lô',
  'Chìa khóa',
  'Văn phòng phẩm',
  'Khác',
];
function dateText(d: Date) {
  return [d.getDate(), d.getMonth() + 1, d.getFullYear()]
    .map((n) => String(n).padStart(2, '0'))
    .join('/');
}
function parseDate(day: string, time: string) {
  const [dd, mm, yyyy] = day.split('/').map(Number),
    [h, m] = time.split(':').map(Number);
  const d = new Date(yyyy, mm - 1, dd, h, m);
  return dateText(d) === day && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) && d.getTime() <= Date.now()
    ? d.toISOString()
    : '';
}
export default function Report() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id?: string }>();
  const board = useAppState(),
    old = board.items.find((i) => i.id === id),
    lost = old?.lost ?? kind === 'lost';
  const start = old ? new Date(old.foundAt) : new Date();
  const [title, name] = useState(old?.title || ''),
    [description, describe] = useState(old?.description || ''),
    [category, categorize] = useState(old?.category || ''),
    [color, paint] = useState(old?.color || '');
  const [campus, select] = useState(old?.campus || campuses[0]),
    [locations, places] = useState<string[]>(old?.locations || (old ? [old.building] : [])),
    [specificLocation, locate] = useState(old?.specificLocation || '');
  const [day, date] = useState(dateText(start)),
    [time, clock] = useState(start.toTimeString().slice(0, 5)),
    [custody, hold] = useState(old?.custody || 'Người nhặt đang giữ');
  const [imageUri, image] = useState(old?.imageUri),
    [review, check] = useState(false),
    [error, fail] = useState(''),
    [saving, save] = useState(false),
    [done, finish] = useState('');
  const [catalog, setCatalog] = useState<Awaited<ReturnType<typeof getCatalog>>>([]);
  const live = !lost;
  const draft = lost;
  useEffect(() => {
    if (!live) return;
    let active = true;
    getCatalog()
      .then((list) => {
        if (active) setCatalog(list);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [live]);
  const buildings =
    catalog.find((o) => o.code === (campus === campuses[0] ? 'LTK' : 'DA'))?.buildings || [];
  const options = live ? buildings.map((b) => b.name) : sites[campuses.indexOf(campus)];
  const foundAt = parseDate(day, time);
  const heading = id ? 'Sửa bài đăng' : lost ? 'Báo mất đồ' : 'Báo nhặt được đồ';
  if (done)
    return (
      <Screen title="Bài đăng của tôi">
        <View style={[s.center, { paddingVertical: 30 }]}>
          <CheckCircle2 color={c.success} size={56} />
          <T b size={20}>
            {id
              ? 'Đã lưu chỉnh sửa'
              : lost
                ? draft
                  ? 'Đã lưu báo mất trong phiên này'
                  : 'Đăng tin tìm đồ thành công'
                : 'Đăng bài nhặt thành công'}
          </T>
          <T>{title}</T>
        </View>
        <Button
          label={lost ? 'Xem bài và gợi ý' : 'Theo dõi bài nhặt'}
          onPress={() =>
            id && router.canGoBack()
              ? router.back()
              : router.replace({ pathname: '/found/[id]', params: { id: done } })
          }
        />
        <Button label="Về trang chủ" kind="outline" onPress={() => router.replace('/')} />
      </Screen>
    );
  if (
    (id && (!old || !open(old) || old.finderId !== board.currentUser.id || busy(board, id))) ||
    (id && !old?.localOnly)
  )
    return (
      <Screen title={heading} back={goBack}>
        <Notice>Chỉ có thể sửa bài báo mất đang mở và lưu trong phiên này.</Notice>
      </Screen>
    );
  function validate() {
    if (!title.trim() || !description.trim() || !category || !locations.length)
      return fail('Vui lòng nhập tên, loại đồ, mô tả và chọn khu vực.');
    if (!foundAt)
      return fail('Kiểm tra ngày DD/MM/YYYY và giờ HH:mm. Không chọn thời điểm trong tương lai.');
    fail('');
    check(true);
  }
  async function submit() {
    if (saving) return;
    const now = new Date().toISOString();
    let item: Item = {
      ...old,
      id: id || 'post-' + now.replace(/[^0-9]/g, ''),
      lost,
      localOnly: draft,
      finderId: board.currentUser.id,
      title: title.trim(),
      category,
      color,
      description: description.trim(),
      campus,
      building: locations[0],
      locations,
      specificLocation: specificLocation.trim(),
      foundAt,
      custody: lost ? '' : custody,
      imageUri,
      status: 'OPEN',
      createdAt: old?.createdAt || now,
    };
    save(true);
    fail('');
    try {
      if (live) item = await publish(item, buildings.find((b) => b.name === locations[0])?.id);
      board.act({ type: 'save', item });
      finish(item.id);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
    }
  }
  const photo = getFoundPostImageSource({ imageUri, imageKey: old?.imageKey });
  return (
    <Screen
      title={review ? 'Xem lại bài đăng' : heading}
      scrollKey={String(review)}
      back={() => {
        if (saving) return;
        if (review) {
          check(false);
          fail('');
        } else goBack();
      }}
    >
      {draft && (
        <Notice warn>
          Chưa hỗ trợ đăng tin mất lên máy chủ. Báo mất này chỉ dùng để tìm gợi ý trên thiết bị và
          sẽ mất khi thoát phiên.
        </Notice>
      )}
      {review ? (
        <>
          {photo && <Image style={s.hero} source={photo} />}
          <T size={21} b>
            {title}
          </T>
          <View style={s.card}>
            <T b>
              {lost ? 'Tin báo mất' : 'Tin nhặt được'} · {category} {color}
            </T>
            <T>{description}</T>
            <T>
              {campus} · {locations.join(', ')} {specificLocation}
            </T>
            <T>{formatDateTime(foundAt)}</T>
            {!lost && <T>{custody}</T>}
          </View>
          <Notice>
            Kiểm tra thông tin công khai trước khi đăng. Giữ kín đặc điểm riêng để xác minh.
          </Notice>
        </>
      ) : (
        <>
          <Notice>Chỉ mô tả đặc điểm chung. Giữ kín dấu hiệu riêng để xác minh đúng chủ.</Notice>
          <Section title="Thông tin đồ vật" icon={Package} />
          <Field
            label="Tên đồ vật *"
            placeholder="Ví dụ: Máy tính Casio fx-580VN X"
            value={title}
            onChangeText={name}
          />
          <T b>Loại đồ *</T>
          <View style={s.wrap}>
            {[...new Set([...categories, ...(old ? [old.category] : [])])].map((v) => (
              <Chip key={v} label={v} active={v === category} onPress={() => categorize(v)} />
            ))}
          </View>
          <T b>Màu chính {color ? '· ' + color : ''}</T>
          <View style={s.wrap}>
            {Object.entries(colors).map(([v, hex]) => (
              <Pressable
                accessibilityLabel={v}
                accessibilityState={{ selected: v === color }}
                key={v}
                onPress={() => paint(v)}
                style={[
                  s.center,
                  {
                    width: 44,
                    height: 44,
                    backgroundColor: hex,
                    borderRadius: 10,
                    justifyContent: 'center',
                    borderColor: v === color ? c.indigo : c.border,
                    borderWidth: v === color ? 2 : 1,
                  },
                ]}
              >
                {v === color && (
                  <Check
                    color={['Trắng', 'Xám', 'Vàng', 'Khác'].includes(v) ? c.text : 'white'}
                    size={21}
                  />
                )}
              </Pressable>
            ))}
          </View>
          <Field
            label="Mô tả *"
            value={description}
            onChangeText={describe}
            multiline
            placeholder="Màu sắc, kiểu dáng, tình trạng bên ngoài…"
          />
          <T b>Ảnh đồ vật (tùy chọn)</T>
          {!imageUri && photo && <Image source={photo} style={s.hero} />}
          <ImagePickerField
            imageUri={imageUri}
            onChange={image}
            title="Chọn ảnh đồ vật"
            description="JPG hoặc PNG, tối đa 10 MB"
          />
          <Section title={lost ? 'Khu vực nghi ngờ làm rơi' : 'Nơi nhặt được đồ'} icon={MapPin} />
          <View style={s.wrap}>
            {campuses.map((v) => (
              <Chip
                key={v}
                label={v}
                active={v === campus}
                onPress={() => {
                  if (v !== campus) {
                    select(v);
                    places([]);
                  }
                }}
              />
            ))}
          </View>
          <T b>{lost ? 'Các khu vực đã đi qua *' : 'Tòa nhà *'}</T>
          <View style={s.wrap}>
            {[...new Set([...(options || []), ...locations])].map((v) => (
              <Chip
                key={v}
                label={v}
                active={locations.includes(v)}
                onPress={() =>
                  places(
                    !lost
                      ? [v]
                      : locations.includes(v)
                        ? locations.filter((l) => l !== v)
                        : [...locations, v],
                  )
                }
              />
            ))}
          </View>
          <Field
            label="Vị trí cụ thể"
            value={specificLocation}
            onChangeText={locate}
            placeholder="Phòng, tầng, khu vực…"
          />
          <Section
            title={lost ? 'Thời gian thất lạc' : 'Thời gian nhặt được'}
            icon={CalendarDays}
          />
          <View style={s.row}>
            <View style={{ flex: 1.4 }}>
              <Field label="Ngày *" value={day} onChangeText={date} placeholder="DD/MM/YYYY" />
            </View>
            <View style={s.fill}>
              <Field label="Giờ *" value={time} onChangeText={clock} placeholder="HH:mm" />
            </View>
          </View>
          {!lost && (
            <>
              <T b>Hiện đang giữ tại</T>
              <View style={s.wrap}>
                {['Người nhặt đang giữ', 'Bảo vệ đang giữ', 'Đoàn – Hội đang giữ'].map((v) => (
                  <Chip key={v} label={v} active={custody === v} onPress={() => hold(v)} />
                ))}
              </View>
            </>
          )}
        </>
      )}
      {!!error && <Notice error>{error}</Notice>}
      <Button
        disabled={saving}
        label={
          saving
            ? 'Đang lưu…'
            : !review
              ? 'Xem lại bài đăng'
              : id
                ? 'Lưu chỉnh sửa'
                : lost
                  ? draft
                    ? 'Lưu báo mất trong phiên'
                    : 'Đăng tin tìm đồ'
                  : 'Đăng bài nhặt đồ'
        }
        onPress={review ? submit : validate}
      />
      {review && (
        <Button label="Chỉnh sửa" disabled={saving} kind="outline" onPress={() => check(false)} />
      )}
    </Screen>
  );
}
