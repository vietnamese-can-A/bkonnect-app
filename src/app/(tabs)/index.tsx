import { useEffect, useState } from 'react';
import { View, ScrollView, TextInput, Pressable, RefreshControl } from 'react-native';
import { Search, CirclePlus, ArrowDownUp, MapPin, X } from 'lucide-react-native';
import { router } from 'expo-router';
import { colors as c } from '@/constants/theme';
import { useAppState } from '@/features/app-state/app-state-context';
import { open } from '@/features/app-state/workflow';
import { Button, Chip, Screen, T, s, Notice } from '@/components/ui';
import { ItemCard } from '@/components/item-card';
const normalize = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
export default function Home() {
  const { items, error, reload } = useAppState();
  const [q, search] = useState(''),
    [campus, pick] = useState(0),
    [building, place] = useState(''),
    [category, group] = useState(''),
    [latest, sort] = useState(true),
    [refreshing, refresh] = useState(false);
  useEffect(() => {
    void reload();
  }, [reload]);
  const active = items.filter((i) => open(i) && !i.localOnly);
  const local = active.filter((i) => !campus || i.campus.includes('Cơ sở ' + campus));
  const buildings = [...new Set(local.map((i) => i.building).filter(Boolean))];
  const cats = [...new Set(local.map((i) => i.category).filter(Boolean))];
  const rows = local
    .filter(
      (i) =>
        (!building || i.building === building) &&
        (!category || i.category === category) &&
        normalize(
          [
            i.title,
            i.category,
            i.campus,
            i.building,
            i.specificLocation,
            i.color,
            i.description,
          ].join(' '),
        ).includes(normalize(q.trim())),
    )
    .sort((a, b) => (latest ? 1 : -1) * (Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  const found = rows.filter((i) => !i.lost),
    lost = rows.filter((i) => i.lost);
  function filter(n: number) {
    pick(n);
    place('');
    group('');
  }
  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            refresh(true);
            void reload().finally(() => refresh(false));
          }}
        />
      }
    >
      <View style={{ gap: 4 }}>
        <T b size={21}>
          Tìm lại đồ thất lạc
        </T>
        <T color={c.textMuted}>Kết nối cộng đồng Bách Khoa</T>
      </View>
      <View style={[s.row, s.blue, { padding: 12 }]}>
        <T b size={16} color={c.indigo} style={s.fill}>
          Bạn làm rơi đồ?
        </T>
        <Button
          label="Báo mất đồ"
          icon={CirclePlus}
          onPress={() => router.push('/report?kind=lost')}
        />
      </View>
      <View
        style={[
          s.row,
          { borderColor: c.borderStrong, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12 },
        ]}
      >
        <Search size={20} color={c.indigo} />
        <TextInput
          style={[s.field, s.fill, { borderWidth: 0, paddingHorizontal: 0 }]}
          accessibilityLabel="Tìm kiếm"
          placeholder="Tìm đồ vật, tòa nhà, màu sắc…"
          placeholderTextColor={c.textMuted}
          value={q}
          onChangeText={search}
        />
        {!!q && (
          <Pressable hitSlop={10} accessibilityLabel="Xóa tìm kiếm" onPress={() => search('')}>
            <X color={c.textMuted} size={18} />
          </Pressable>
        )}
      </View>
      <View style={s.group}>
        <View style={[s.row, { backgroundColor: '#E1EAF1', borderRadius: 10, padding: 4, gap: 4 }]}>
          {['Cơ sở 1 (Lý Thường Kiệt)', 'Cơ sở 2 (Dĩ An)'].map((name, index) => {
            const on = campus === index + 1;
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => filter(on ? 0 : index + 1)}
                style={[
                  s.row,
                  s.fill,
                  {
                    padding: 6,
                    gap: 2,
                    minHeight: 48,
                    justifyContent: 'center',
                    backgroundColor: on ? c.indigo : 'transparent',
                    borderRadius: 8,
                  },
                ]}
              >
                <MapPin size={14} color={on ? 'white' : c.indigo} />
                <T
                  size={12}
                  b
                  color={on ? 'white' : c.text}
                  style={{ textAlign: 'center', flexShrink: 1 }}
                >
                  {name}
                </T>
              </Pressable>
            );
          })}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
          <Chip
            label="Tất cả"
            active={!building && !category && !campus}
            onPress={() => {
              filter(0);
              search('');
            }}
          />
          {buildings.map((b) => (
            <Chip
              key={b}
              label={b}
              active={building === b}
              onPress={() => place(building === b ? '' : b)}
            />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
          {cats.map((a) => (
            <Chip
              key={a}
              label={a}
              active={category === a}
              onPress={() => group(category === a ? '' : a)}
            />
          ))}
        </ScrollView>
      </View>
      {!!error && (
        <>
          <Notice error>{error}</Notice>
          <Button kind="outline" label="Thử lại" onPress={reload} />
        </>
      )}
      <View style={s.row}>
        <View style={s.fill}>
          <T b size={17}>
            {q ? 'Kết quả tìm kiếm' : 'Đồ nhặt được gần đây'}
          </T>
          <T size={12} color={c.textMuted}>
            {found.length} đồ nhặt được · {lost.length} báo mất
          </T>
        </View>
        <Button
          small
          kind="outline"
          icon={ArrowDownUp}
          label={latest ? 'Mới nhất' : 'Cũ nhất'}
          onPress={() => sort(!latest)}
        />
      </View>
      {!rows.length && !error && (
        <>
          <Notice>Chưa có kết quả phù hợp. Thử từ khóa khác hoặc đăng tin báo mất.</Notice>
          <Button
            label="Xóa bộ lọc"
            kind="outline"
            onPress={() => {
              search('');
              filter(0);
            }}
          />
        </>
      )}
      {found.map((i) => (
        <ItemCard item={i} key={i.id} />
      ))}
      {!!lost.length && (
        <T size={17} b>
          Bài báo mất trong cộng đồng
        </T>
      )}
      {lost.map((i) => (
        <ItemCard item={i} key={i.id} />
      ))}
    </Screen>
  );
}
