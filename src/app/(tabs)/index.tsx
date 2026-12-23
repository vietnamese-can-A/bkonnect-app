import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { FormTextInput } from '@/components/form-field';
import { AppHeader } from '@/components/app-header';
import { FoundPostCard } from '@/components/found-post-card';
import { colors, radii, shadows } from '@/constants/theme';
import { useAppState, useActivityRefresh } from '@/features/app-state/app-state-context';
import { apiFetch } from '@/services/apiService';
import type { FoundPost } from '@/types/domain';

type Catalog = {
  categories: { name: string }[];
  campuses: { name: string; buildings: { name: string }[] }[];
};
type Page = { items: FoundPost[]; pagination: { totalItems: number; hasNextPage: boolean } };
const all = 'Tất cả';
export default function HomeScreen() {
  useActivityRefresh();
  const { currentUser, matches, refreshActivities } = useAppState();
  const { width } = useWindowDimensions();
  const [catalog, setCatalog] = useState<Catalog>({ categories: [], campuses: [] });
  const [campus, setCampus] = useState(all);
  const [building, setBuilding] = useState(all);
  const [category, setCategory] = useState(all);
  const [sortBy, setSortBy] = useState('Mới nhất');
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [posts, setPosts] = useState<FoundPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [total, setTotal] = useState(0);
  const [nextPage, setPage] = useState(0);
  const requests = useRef(0);
  const contentWidth = Math.min(width - 32, 608);
  const contentOffset = (width - contentWidth) / 2;
  const campusOptions = [all, ...catalog.campuses.map(c => c.name)];
  const categoryFilters = [all, ...catalog.categories.map(c => c.name)];
  const site = catalog.campuses.find(c => c.name === campus);
  const availableBuildings = [all, ...(site?.buildings.map(b => b.name) ?? [])];

  useEffect(() => {
    const id = setTimeout(() => setSearch(text.trim()), 350);
    return () => clearTimeout(id);
  }, [text]);

  useFocusEffect(useCallback(() => {
    let active = true;
    void apiFetch<Catalog>('/master-data').then(response => {
      if (active && response.data) setCatalog(response.data);
    });
    return () => { active = false; };
  }, []));

  const fetchFeedPosts = useCallback(async (page = 1) => {
    const id = ++requests.current;
    setIsLoading(true);
    setErrorMsg('');
    const params = new URLSearchParams();
    if (campus !== all) params.set('campus', campus);
    if (building !== all) params.set('building', building);
    if (category !== all) params.set('category', category);
    if (search) params.set('q', search);
    params.set('page', String(page));
    params.set('sort', sortBy === 'Mới nhất' ? 'newest' : 'oldest');
    const result = await apiFetch<Page>('/items/feed?' + params.toString());
    if (id !== requests.current) return;
    if (result.data) {
      const { items, pagination } = result.data;
      setPosts(previous => page === 1 ? items : [...previous, ...items.filter(item => !previous.some(p => p.id === item.id))]);
      setTotal(pagination.totalItems);
      setPage(pagination.hasNextPage ? page + 1 : 0);
    } else {
      if (page === 1) { setPosts([]); setTotal(0); setPage(0); }
      setErrorMsg(result.message || 'Không lấy được danh sách.');
    }
    setIsLoading(false);
  }, [campus, building, category, search, sortBy]);

  useFocusEffect(useCallback(() => {
    void fetchFeedPosts();
    return () => { requests.current++; };
  }, [fetchFeedPosts]));

  const unreadCount = matches.filter(match => match.status === 'POSSIBLE' && !match.isRead).length;
  const openPost = (id: string) => router.push({ pathname: '/found/[id]', params: { id } });

  const headerRight = (
    <View style={styles.headerActions}>
      <Pressable
        accessibilityLabel="Mở trung tâm khớp tiềm năng"
        onPress={() => router.push('/matches')}
        style={({ pressed }) => [styles.notificationButton, pressed && styles.pressed]}>
        <Text style={styles.notificationIcon}>●</Text>
        {unreadCount > 0 && (
          <View style={styles.notificationCount}>
            <Text style={styles.notificationCountText}>{unreadCount}</Text>
          </View>
        )}
      </Pressable>
      <View style={styles.headerAvatar}>
        <Text style={styles.headerAvatarText}>{currentUser.initials}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <AppHeader right={headerRight} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            colors={[colors.indigo]}
            onRefresh={() => { void fetchFeedPosts(); void refreshActivities(); }}
            refreshing={isLoading && posts.length > 0}
            tintColor={colors.indigo}
          />
        }>
        <View style={[styles.content, { marginLeft: contentOffset, width: contentWidth }]}>
          {/* Card Báo mất đồ */}
          <View style={styles.lostCard}>
            <Text style={styles.lostCardTitle}>Bạn làm rơi đồ?</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/(tabs)/create', params: { type: 'LOST', editId: '' } })}
              style={({ pressed }) => [styles.reportLostButton, pressed && styles.pressed]}>
              <Text style={styles.reportLostButtonIcon}>＋</Text>
              <Text style={styles.reportLostButtonText}>Báo mất đồ</Text>
            </Pressable>
          </View>

          <FormTextInput accessibilityLabel="Tìm đồ" placeholder="Tìm tên đồ, màu sắc, địa điểm…" value={text}
            returnKeyType="search" onChangeText={setText} onSubmitEditing={() => setSearch(text.trim())} />
          <Text style={styles.filterLabel}>Cơ sở</Text>
          <View style={styles.campusContainer}>
            {campusOptions.map((item) => {
              const active = campus === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => { setCampus(item); setBuilding(all); }}
                  style={[styles.campusTab, active && styles.campusTabActive]}>
                  <Text style={[styles.campusTabText, active && styles.campusTabTextActive]}>
                    {item.split(' (')[0]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {site && (
          <>
          <Text style={styles.filterLabel}>Tòa nhà</Text>
          <ScrollView contentContainerStyle={styles.chipsRow} horizontal showsHorizontalScrollIndicator={false}>
            {availableBuildings.map((item) => {
              const active = building === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setBuilding(item)}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{item}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          </>
          )}
          <Text style={styles.filterLabel}>Loại đồ</Text>
          <ScrollView contentContainerStyle={styles.chipsRow} horizontal showsHorizontalScrollIndicator={false}>
            {categoryFilters.map((item) => {
              const active = category === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setCategory(item)}
                  style={[styles.categoryChip, active && styles.categoryChipActive]}>
                  <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]}>
                    {item}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Feed Header with count & sort */}
          <View style={styles.feedHeader}>
            <View>
              <View style={styles.feedTitleRow}>
                <Text style={styles.feedTitle}>Đồ nhặt được gần đây</Text>
                <View style={styles.blueDot} />
              </View>
              <Text style={styles.feedSubtitle}>
                {total} kết quả
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSortBy(sortBy === 'Mới nhất' ? 'Cũ nhất' : 'Mới nhất')}
              style={styles.sortButton}>
              <Text style={styles.sortButtonText}>≡ {sortBy} ▾</Text>
            </Pressable>
          </View>

          {/* Posts List */}
          {isLoading && !posts.length ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.indigo} size="large" />
              <Text style={styles.loadingText}>Đang tải vật phẩm...</Text>
            </View>
          ) : (
            <View style={styles.list}>
              {posts.map((post) => (
                <View key={post.id} style={styles.postWrap}>
                  <FoundPostCard post={post} onPress={() => openPost(post.id)} />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => openPost(post.id)}
                    style={({ pressed }) => [styles.claimButton, pressed && styles.pressed]}>
                    <Text style={styles.claimText}>{post.finderId === currentUser.id ? 'Xem bài của tôi' : 'Xem chi tiết và nhận đồ'}</Text>
                  </Pressable>
                </View>
              ))}

              {!!errorMsg && <Pressable style={styles.empty} onPress={() => void fetchFeedPosts()}>
                <Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorMsg}</Text>
                <Text style={styles.sortButtonText}>Thử lại</Text>
              </Pressable>}
              {!!nextPage && <Pressable disabled={isLoading} style={styles.sortButton} onPress={() => void fetchFeedPosts(nextPage)}>
                <Text style={[styles.sortButtonText, { textAlign: 'center' }]}>{isLoading ? 'Đang tải…' : 'Xem thêm'}</Text>
              </Pressable>}
              {!errorMsg && posts.length === 0 && (
                <View style={styles.empty}>
                  <Text style={styles.emptyTitle}>Chưa có vật phẩm phù hợp</Text>
                  <Text style={styles.emptyText}>Thử đổi bộ lọc hoặc đăng bài nhặt đồ đầu tiên.</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  scrollContent: { paddingBottom: 48 },
  content: { gap: 14, marginTop: 16 },
  headerActions: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  notificationButton: {
    alignItems: 'center',
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 16,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    position: 'relative',
    width: 34,
  },
  notificationIcon: { color: colors.white, fontSize: 13 },
  notificationCount: {
    alignItems: 'center',
    backgroundColor: '#EF4444',
    borderColor: colors.indigo,
    borderRadius: 8,
    borderWidth: 2,
    height: 17,
    justifyContent: 'center',
    minWidth: 17,
    position: 'absolute',
    right: -5,
    top: -5,
  },
  notificationCountText: { color: colors.white, fontSize: 9, fontWeight: '900' },
  headerAvatar: {
    alignItems: 'center',
    backgroundColor: colors.indigoDark,
    borderRadius: 16,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  headerAvatarText: { color: colors.white, fontSize: 11, fontWeight: '800' },

  /* Lost Card */
  lostCard: {
    alignItems: 'center',
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.large,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    ...shadows.card,
  },
  lostCardTitle: { color: colors.indigo, fontSize: 17, fontWeight: '900' },
  reportLostButton: {
    alignItems: 'center',
    backgroundColor: colors.indigo,
    borderRadius: radii.medium,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  reportLostButtonIcon: { color: colors.white, fontSize: 15, fontWeight: '900' },
  reportLostButtonText: { color: colors.white, fontSize: 13, fontWeight: '800' },

  // The content gap is 14. Pull each label closer to the filter it names.
  filterLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginBottom: -8 },

  /* Campus Selector */
  campusContainer: {
    backgroundColor: '#E2E8F0',
    borderRadius: radii.medium,
    flexDirection: 'row',
    padding: 4,
    gap: 4,
  },
  campusTab: {
    alignItems: 'center',
    borderRadius: radii.small,
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  campusTabActive: {
    backgroundColor: colors.indigo,
    ...shadows.card,
  },
  campusPin: { color: colors.textMuted, fontSize: 12 },
  campusPinActive: { color: colors.white },
  campusTabText: { color: colors.textMuted, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  campusTabTextActive: { color: colors.white, fontWeight: '800' },

  /* Chips */
  chipsRow: { gap: 8, paddingRight: 16 },
  chip: {
    backgroundColor: colors.indigoSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: colors.indigo },
  chipText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: colors.white, fontWeight: '800' },

  categoryChip: {
    backgroundColor: '#EFF6FF',
    borderColor: colors.border,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  categoryChipActive: { backgroundColor: '#DBEAFE', borderColor: colors.blue },
  categoryChipText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  categoryChipTextActive: { color: colors.blueDark, fontWeight: '800' },

  /* Feed Header */
  feedHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  feedTitleRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  feedTitle: { color: colors.text, fontSize: 17, fontWeight: '900' },
  blueDot: { backgroundColor: colors.blue, borderRadius: 4, height: 8, width: 8 },
  feedSubtitle: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  sortButton: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    ...shadows.card,
  },
  sortButtonText: { color: colors.text, fontSize: 12, fontWeight: '700' },

  /* List & Cards */
  list: { gap: 12 },
  postWrap: { gap: 6 },
  claimButton: {
    alignItems: 'center',
    backgroundColor: colors.indigo,
    borderRadius: radii.medium,
    minHeight: 40,
    justifyContent: 'center',
  },
  claimText: { color: colors.white, fontSize: 13, fontWeight: '800' },

  loadingBox: {
    alignItems: 'center',
    gap: 8,
    justifyContent: 'center',
    paddingVertical: 32,
  },
  loadingText: { color: colors.textMuted, fontSize: 12 },
  empty: {
    alignItems: 'center',
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radii.medium,
    borderWidth: 1,
    gap: 5,
    padding: 28,
  },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: 12 },
  pressed: { opacity: 0.8 },
});
