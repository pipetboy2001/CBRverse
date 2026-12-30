import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCatalogQuery } from '../queries';
import CoverImage from '../CoverImage';
import Skeleton from '../Skeleton';
import { tapFeedback } from '../haptics';
import { issueLabel, releaseLabel } from '../issueLabels';
import { SOURCES, useSources } from '../sources';
import { useThemedStyles, useTheme } from '../theme';

// Keys are each site's own search parameters, so they differ per source.
const FILTERS_BY_SOURCE = {
  marmota: [
    { key: '', label: 'Todos' },
    { key: 'genre[]=marvel-comics', label: 'Marvel' },
    { key: 'genre[]=dc-comics', label: 'DC' },
    { key: 'genre[]=image-comics', label: 'Image' },
    { key: 'genre[]=dark-horse', label: 'Dark Horse' },
    { key: 'genre[]=indies', label: 'Indies' },
    { key: 'status[]=on-going', label: 'En emisión' },
  ],
  megabanana: [
    { key: '', label: 'Todos' },
    { key: 'marvel', label: 'Marvel' },
    { key: 'dc', label: 'DC' },
    { key: 'image', label: 'Image' },
    { key: 'dark-horse', label: 'Dark Horse' },
    { key: 'independientes', label: 'Indies' },
  ],
};

// Solo marmota deja elegir el orden. megabanana no publica por número y siempre da primero sus series nuevas:
// se muestra esa única opción para que se sepa qué se está viendo.
const NEW_SERIES = { key: 'new-manga', label: 'Series nuevas' };
const ORDERS_BY_SOURCE = {
  marmota: [{ key: 'latest', label: 'Recientes' }, NEW_SERIES],
  megabanana: [NEW_SERIES],
};

const TILE_TARGET_WIDTH = 150;
const TILE_MAX_WIDTH = 200;

// Dropdown with one active option, at the `top` given by measureMenuTop; null: closed.
function OptionMenu({ onClose, options, value, onSelect, top }) {
  const insets = useSafeAreaInsets();
  // En Android measureInWindow descuenta la barra de estado, y este Modal empieza detrás de ella.
  const offset = Platform.OS === 'android' ? insets.top : 0;
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Modal
      visible={top !== null}
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.menuBackdrop} onPress={onClose} />
      <View style={[styles.menuSheet, { top: top + offset }]}>
        {options.map((opt) => {
          const active = value === opt.key;
          return (
            <Pressable
              key={opt.key}
              style={styles.menuRow}
              onPress={() => {
                onSelect(opt.key);
                onClose();
              }}
            >
              <View style={styles.menuRowMain}>
                {opt.icon && <Ionicons name={opt.icon} size={18} color={active ? c.primary : c.textMuted} />}
                <Text style={[styles.menuLabel, active && { color: c.primary, fontWeight: '700' }]}>{opt.label}</Text>
              </View>
              {active && <Ionicons name="checkmark" size={18} color={c.primary} />}
            </Pressable>
          );
        })}
      </View>
    </Modal>
  );
}

// Un menú se abre justo debajo del botón que lo muestra.
const measureMenuTop = (ref, onTop) => ref.current.measureInWindow((x, y, w, h) => onTop(y + h + 6));

function SourceHeaderButton({ label, icon, onOpen }) {
  const ref = useRef(null);
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable ref={ref} onPress={() => measureMenuTop(ref, onOpen)} style={styles.headerBtn} hitSlop={8}>
      <Ionicons name={icon} size={14} color={c.text} />
      <Text style={styles.headerBtnText}>{label}</Text>
      <Ionicons name="chevron-down" size={14} color={c.text} />
    </Pressable>
  );
}

function OrderTabs({ options, value, onChange }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.orders} accessibilityRole="tablist">
      {options.map((o) => {
        const active = options.length === 1 || o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={[styles.order, active && styles.orderActive]}
            hitSlop={{ top: 6, bottom: 6 }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.orderText, active && styles.orderTextActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function CatalogScreen({ navigation }) {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [filterMenuTop, setFilterMenuTop] = useState(null);
  const [order, setOrder] = useState('latest');
  const filterBtnRef = useRef(null);
  const [page, setPage] = useState(1);
  const { enabled: enabledSources, loaded: sourcesLoaded } = useSources();
  const [source, setSource] = useState(null);
  const [sourceMenuTop, setSourceMenuTop] = useState(null);
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);

  // Keep the active source valid as the enabled set loads or changes in Ajustes.
  useEffect(() => {
    if (enabledSources.length && !enabledSources.includes(source)) {
      setSource(enabledSources[0]);
      setPage(1);
    }
  }, [enabledSources, source]);

  // The source selector lives in the header, next to the tab title.
  useEffect(() => {
    navigation.setOptions({
      headerRight:
        enabledSources.length > 1
          ? () => (
              <SourceHeaderButton
                label={SOURCES[source]?.label ?? ''}
                icon={SOURCES[source]?.icon}
                onOpen={setSourceMenuTop}
              />
            )
          : undefined,
    });
  }, [navigation, enabledSources, source]);

  const { data, isLoading, isFetching, isError, refetch } = useCatalogQuery(submittedQuery, page, filter, source, order);
  const orders = !submittedQuery && ORDERS_BY_SOURCE[source]; // una búsqueda va por relevancia
  const showLatest = source === 'marmota' && orders && order === 'latest'; // megabanana no informa el último número
  const activeFilter = filter && FILTERS_BY_SOURCE[source]?.find((f) => f.key === filter)?.label;
  const items = data?.items ?? [];
  const hasNext = data?.hasNext ?? false;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const numColumns = Math.max(2, Math.floor(width / TILE_TARGET_WIDTH));
  const tileWidth = Math.min(TILE_MAX_WIDTH, width / numColumns);

  const search = () => {
    setSubmittedQuery(query);
    setPage(1);
  };

  const clear = () => {
    setQuery('');
    setSubmittedQuery('');
    setPage(1);
  };

  if (!sourcesLoaded) return <ActivityIndicator style={{ flex: 1 }} color={c.text} />;

  if (!enabledSources.length) {
    return (
      <View style={[styles.container, styles.onboarding]}>
        <Ionicons name="compass-outline" size={40} color={c.textMuted} />
        <Text style={styles.empty}>Elige tus fuentes para empezar a explorar cómics.</Text>
        <Pressable style={styles.onboardingBtn} onPress={() => navigation.navigate('Sources')}>
          <Text style={styles.onboardingBtnText}>Elegir fuentes</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={c.textMuted} style={styles.searchIcon} />
          <TextInput
            style={styles.input}
            placeholder="Buscar cómics..."
            placeholderTextColor={c.textMuted}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
            returnKeyType="search"
          />
          {query.length > 0 && (
            <Pressable style={styles.clearBtn} onPress={clear} accessibilityRole="button" accessibilityLabel="Limpiar búsqueda">
              <Ionicons name="close-circle" size={20} color={c.textMuted} />
            </Pressable>
          )}
        </View>
        {source && (
          <Pressable
            ref={filterBtnRef}
            onPress={() => measureMenuTop(filterBtnRef, setFilterMenuTop)}
            style={[styles.filterBtn, activeFilter && styles.filterBtnActive]}
            accessibilityRole="button"
            accessibilityLabel={activeFilter ? `Filtro: ${activeFilter}` : 'Filtrar por editorial'}
          >
            <Ionicons name="options-outline" size={20} color={activeFilter ? c.onPrimary : c.text} />
            {activeFilter && <Text style={styles.filterBtnText}>{activeFilter}</Text>}
          </Pressable>
        )}
      </View>
      {orders && (
        <OrderTabs
          options={orders}
          value={order}
          onChange={(o) => {
            if (orders.length === 1) return; // no pisa el orden elegido en la otra fuente
            setOrder(o);
            setPage(1);
          }}
        />
      )}

      {isLoading ? (
        <View style={styles.skeletonGrid}>
          {/* Por filas y sin flexWrap, igual que la FlatList: dos tarjetas pueden medir algo más que el ancho. */}
          {[0, 1, 2].map((row) => (
            <View key={row} style={styles.skeletonRow}>
              {Array.from({ length: numColumns }, (_, i) => (
                <View key={i} style={[styles.card, { width: tileWidth }]}>
                  <Skeleton style={styles.cover} />
                  <Skeleton style={styles.skeletonTitle} />
                  {showLatest && <Skeleton style={styles.skeletonLatest} />}
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.slug}
          key={`${numColumns}-${filter}-${source}-${order}-${page}`} // back to the top when any of them changes
          numColumns={numColumns}
          contentContainerStyle={{ padding: 8, paddingBottom: insets.bottom + 16, alignItems: 'center' }}
          columnWrapperStyle={{ width: tileWidth * numColumns }} // una última fila incompleta queda a la izquierda
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={c.text} />}
          ListEmptyComponent={
            isError ? (
              <View style={styles.onboarding}>
                <Ionicons name="cloud-offline-outline" size={32} color={c.textMuted} />
                <Text style={styles.empty}>No se pudo cargar el catálogo. Revisa tu conexión.</Text>
                <Pressable style={styles.onboardingBtn} onPress={refetch}>
                  <Text style={styles.onboardingBtnText}>Reintentar</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={styles.empty}>No encontramos cómics con esa búsqueda.</Text>
            )
          }
          renderItem={({ item }) => (
            <Pressable
              style={[styles.card, { width: tileWidth }]}
              onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
            >
              {/* El fondo queda a la vista mientras baja la portada; si no, al irse el skeleton habría un hueco. */}
              <View style={styles.cover}>
                <CoverImage uri={item.cover} style={StyleSheet.absoluteFill} resizeMode="cover" />
              </View>
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
              {showLatest && item.latest && (
                <Text style={styles.latest} numberOfLines={1}>
                  {[issueLabel(item.latest.title), releaseLabel(item.latest.date)].filter(Boolean).join(' · ')}
                </Text>
              )}
            </Pressable>
          )}
          ListFooterComponent={
            (page > 1 || hasNext) && <View style={styles.pager}>
              <Pressable
                disabled={page <= 1}
                onPress={() => setPage((p) => p - 1)}
                style={[styles.pagerBtn, page <= 1 && styles.pagerBtnHidden]}
              >
                <Text style={styles.pagerText}>Anterior</Text>
              </Pressable>
              <Text style={styles.pagerLabel}>
                {isFetching ? <ActivityIndicator size="small" color={c.textMuted} /> : `Página ${page}`}
              </Text>
              <Pressable
                disabled={!hasNext}
                onPress={() => setPage((p) => p + 1)}
                style={[styles.pagerBtn, !hasNext && styles.pagerBtnHidden]}
              >
                <Text style={styles.pagerText}>Siguiente</Text>
              </Pressable>
            </View>
          }
        />
      )}
      <OptionMenu
        top={filterMenuTop}
        onClose={() => setFilterMenuTop(null)}
        options={FILTERS_BY_SOURCE[source] ?? []}
        value={filter}
        onSelect={(f) => {
          tapFeedback();
          setFilter(f);
          setPage(1);
        }}
      />
      <OptionMenu
        top={sourceMenuTop}
        onClose={() => setSourceMenuTop(null)}
        options={enabledSources.map((key) => ({ key, label: SOURCES[key].label, icon: SOURCES[key].icon }))}
        value={source}
        onSelect={(s) => {
          tapFeedback();
          setSource(s);
          setFilter('');
          setPage(1);
        }}
      />
    </View>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: c.background },
  onboarding: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  onboardingBtn: { backgroundColor: c.primary, borderRadius: 8, paddingVertical: 12, paddingHorizontal: 24, marginTop: 4 },
  onboardingBtnText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: c.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  headerBtnText: { color: c.text, fontWeight: '600', fontSize: 13 },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  menuSheet: {
    position: 'absolute',
    right: 12,
    minWidth: 160,
    backgroundColor: c.surface,
    borderRadius: 12,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  menuRowMain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuLabel: { color: c.text, fontSize: 14, fontWeight: '600' },
  searchRow: { flexDirection: 'row', gap: 8, marginHorizontal: 8, marginTop: 8 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: c.surface,
  },
  filterBtnActive: { backgroundColor: c.primary },
  filterBtnText: { color: c.onPrimary, fontWeight: '700', fontSize: 13 },
  orders: { flexDirection: 'row', gap: 20, marginHorizontal: 14, marginTop: 6 },
  order: { paddingVertical: 8, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  orderActive: { borderBottomColor: c.primary },
  orderText: { color: c.textMuted, fontWeight: '600', fontSize: 14 },
  orderTextActive: { color: c.text },
  latest: { color: c.textMuted, fontSize: 11, marginTop: 2 },
  empty: { color: c.textMuted, textAlign: 'center', marginTop: 40 },
  searchIcon: { position: 'absolute', left: 12, zIndex: 1 },
  input: {
    flex: 1,
    backgroundColor: c.surface,
    color: c.text,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingLeft: 36,
    paddingRight: 44,
    paddingVertical: 10,
  },
  clearBtn: { position: 'absolute', right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 6 },
  cover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 6, overflow: 'hidden', backgroundColor: c.surfaceHigh },
  title: { color: c.text, fontSize: 11, marginTop: 4 },
  skeletonGrid: { flex: 1, overflow: 'hidden', alignItems: 'center', padding: 8 },
  skeletonRow: { flexDirection: 'row' },
  // Barra + márgenes = el alto de una línea de title y de latest.
  skeletonTitle: { height: 11, width: '70%', marginTop: 6, marginBottom: 2, borderRadius: 4 },
  skeletonLatest: { height: 10, width: '40%', marginTop: 4, marginBottom: 3, borderRadius: 4 },
  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 20,
    width: '100%',
  },
  pagerBtn: { backgroundColor: c.surface, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  pagerBtnHidden: { opacity: 0 }, // conserva su lugar: el resto de la barra no se corre al cambiar de página
  pagerText: { color: c.text, fontWeight: '600' },
  pagerLabel: { color: c.textSecondary, minWidth: 90, textAlign: 'center' },
});
