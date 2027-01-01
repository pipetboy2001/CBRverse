import { useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, Image, Pressable, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueries } from '@tanstack/react-query';
import * as ScreenOrientation from 'expo-screen-orientation';
import { chapterQuery, panelsQuery, useMarkReadMutation, useTouchSeriesOpenMutation } from '../queries';
import { useAuth, storage } from '../AuthContext';
import ZoomablePage from '../ZoomablePage';
import PageImage from '../PageImage';
import { cascadeLayouts, cascadePosition } from '../readerMath';
import { WHOLE_PAGE, frameFocus, readingSteps, zoneFrame } from '../panelMath';
import PageTimeline from '../PageTimeline';
import Skeleton from '../Skeleton';
import { loadDirection, loadPage, saveDirection, savePage, saveLastChapterSlug } from '../readingProgress';
import { successFeedback } from '../haptics';
import { useTheme } from '../theme';
import {
  MANGA_SIDE_KEY,
  MANGA_SIDES,
  PANEL_PREFS,
  READER_DIRECTIONS as DIRECTIONS,
  READER_MODE_KEY as MODE_KEY,
  READER_MODES as MODES,
  READER_ORIENTATION_KEY,
  READER_ORIENTATIONS,
  usePanelPrefs,
} from '../readerPrefs';

const lockOrientation = (landscape) =>
  ScreenOrientation.lockAsync(
    landscape ? ScreenOrientation.OrientationLock.LANDSCAPE : ScreenOrientation.OrientationLock.PORTRAIT_UP
  ).catch(() => {}); // not supported everywhere (e.g. some web browsers); reading still works

const PRELOAD_AHEAD = 6; // páginas que se bajan por adelantado
const PRELOAD_BEHIND = 3; // y hacia atrás, por si se retomó a mitad del capítulo
const TAP_SCROLL = 0.75; // fracción de pantalla que avanza un toque en cascada
const LAST_STEP = -1;
const NO_FOCUS = { scale: 1, x: 0, y: 0 };

export default function ReaderScreen({ route, navigation }) {
  // suppressDeactivateWarnings: en navegadores sin Wake Lock, desactivar lanza un error.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  const { seriesSlug, seriesTitle, cover, chapters, index } = route.params;
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const { colors: c } = useTheme(); // reader chrome stays dark; only accents follow the theme
  const markReadMutation = useMarkReadMutation(token);
  const touchOpenMutation = useTouchSeriesOpenMutation(token);
  const markedRef = useRef(new Set());
  const listRef = useRef(null);
  const restoreItem = useRef(0);
  const scrollY = useRef(0);
  const reported = useRef({}); // última posición informada por la lista: { ci, page, done }
  const preloaded = useRef(new Set());
  const [ratios, setRatios] = useState({}); // uri -> alto/ancho real, a medida que cargan
  const [hint, setHint] = useState(true);
  const [size, setSize] = useState(null);
  const [mode, setMode] = useState('vertical');
  const [direction, setDirection] = useState('comic');
  const [mangaSide, setMangaSide] = useState('left');
  const [landscape, setLandscape] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Modo Viñetas: el elemento de la lista que se está viendo y en qué paso va (ver readingSteps).
  const [spot, setSpot] = useState({ item: 0, step: 0 });
  const [wholePage, setWholePage] = useState(false);
  const [panelPrefs, savePanelPref] = usePanelPrefs();
  // Chapters are chained: the list holds chapters[index .. index + loadedCount - 1].
  const [loadedCount, setLoadedCount] = useState(1);
  const [current, setCurrent] = useState({ ci: index, page: 0 });
  const [resumedIndex, setResumedIndex] = useState(null); // la lista espera a saber dónde abrir

  const results = useQueries({
    queries: chapters
      .slice(index, index + loadedCount)
      .map((ch) => chapterQuery(seriesSlug, ch.slug)),
  });

  // Pages of every loaded chapter, each chapter followed by an "end of chapter" card.
  const items = [];
  const chapterStart = {};
  for (const [k, r] of results.entries()) {
    if (!r.data) break;
    const ci = index + k;
    chapterStart[ci] = items.length;
    r.data.images.forEach((uri, page) =>
      items.push({ type: 'page', uri, ci, page, total: r.data.images.length, last: page === r.data.images.length - 1 })
    );
    items.push({ type: 'end', ci });
  }
  const guided = mode === 'guided';
  const manga = direction === 'manga'; // en qué orden van las viñetas
  // Hacia dónde están las páginas siguientes, y con eso los toques, el deslizar y la barra. La cascada va hacia abajo.
  const rtl = manga && mangaSide === 'left' && mode !== 'vertical';
  const goToItem = (item, step = 0) => {
    setWholePage(false);
    setSpot({ item, step });
  };
  // La página actual y sus vecinas, para que al llegar ya se sepa dónde están sus viñetas.
  const nearby = guided
    ? [0, 1, 2, -1].map((d) => spot.item + d).filter((i) => items[i]?.type === 'page')
    : [];
  const detected = useQueries({ queries: nearby.map((i) => panelsQuery(items[i].uri, manga)) });
  const pageCount = (ci) => results[ci - index]?.data?.images.length ?? 0;
  const lastLoaded = index + loadedCount - 1;
  const canLoadMore = lastLoaded < chapters.length - 1 && !!results[loadedCount - 1]?.data;
  const loadNext = () => canLoadMore && setLoadedCount((c) => c + 1);
  const saveRatio = (uri, ratio) => setRatios((r) => (r[uri] === ratio ? r : { ...r, [uri]: ratio }));

  useEffect(() => {
    storage.getItemAsync(MODE_KEY).then((m) => MODES[m] && setMode(m));
    storage.getItemAsync(READER_ORIENTATION_KEY).then((o) => {
      if (o !== 'landscape') return;
      lockOrientation(true);
      setLandscape(true);
    });
    return () => lockOrientation(false); // the rest of the app is portrait-only
  }, []);

  useEffect(() => {
    // Al abrir un capítulo (terminado o no) la serie entra/sube en el historial,
    // y "Continuar" en la pantalla de la serie recuerda que este es el que quedó a medias.
    saveLastChapterSlug(storage, seriesSlug, chapters[index].slug);
    touchOpenMutation.mutate({ seriesSlug, seriesTitle, cover });
  }, [index]);

  const firstCount = pageCount(index);
  useEffect(() => {
    if (!firstCount) return;
    let cancelled = false;
    Promise.all([
      loadPage(storage, seriesSlug, chapters[index].slug, firstCount),
      loadDirection(storage, seriesSlug),
      storage.getItemAsync(MANGA_SIDE_KEY).catch(() => null),
    ]).then(([page, savedDirection, savedSide]) => {
      if (cancelled) return;
      restoreItem.current = page; // el capítulo inicial empieza en el elemento 0
      reported.current = {};
      setDirection(savedDirection);
      if (MANGA_SIDES[savedSide]) setMangaSide(savedSide);
      setCurrent({ ci: index, page });
      goToItem(page);
      setResumedIndex(index);
    });
    return () => {
      cancelled = true;
    };
  }, [index, firstCount]);

  const currentChapter = chapters[current.ci];

  // Baja y mide las páginas vecinas, también las del próximo capítulo si ya está en la lista. Tienen que
  // medirse antes de entrar en pantalla: si una crece mientras se sube por ella, la lectura salta.
  useEffect(() => {
    if (resumedIndex !== index || !(current.ci in chapterStart)) return;
    const preload = () => {
      const at = chapterStart[current.ci] + current.page;
      const ahead = items.slice(at, at + PRELOAD_AHEAD + 1);
      const behind = items.slice(Math.max(at - PRELOAD_BEHIND, 0), at).reverse();
      for (const { uri } of [...ahead, ...behind]) {
        if (!uri || preloaded.current.has(uri)) continue;
        preloaded.current.add(uri);
        // Con callbacks y no con promesa: en web solo existe esta forma.
        Image.getSize(
          uri,
          (width, height) => width > 0 && height > 0 && saveRatio(uri, height / width),
          () => preloaded.current.delete(uri) // se intenta de nuevo más adelante; la página muestra su propio error
        );
      }
    };
    // La espera evita bajar todo lo que se cruza al arrastrar la barra de páginas en un capítulo largo.
    const t = setTimeout(preload, 150);
    return () => clearTimeout(t);
  }, [current.ci, current.page, items.length, resumedIndex, index]);

  // El cartel de "tocá para avanzar/retroceder" aparece al abrir y cada vez que
  // cambia de modo o de sentido, porque las zonas tocables son distintas.
  useEffect(() => {
    setHint(true);
    const t = setTimeout(() => setHint(false), 2500);
    return () => clearTimeout(t);
  }, [mode, rtl]);

  const goTo = (newIndex) => {
    setZoomed(false);
    setLoadedCount(1);
    setCurrent({ ci: newIndex, page: 0 });
    goToItem(0);
    navigation.setParams({ index: newIndex });
  };

  const currentItem = () => (guided ? spot.item : (chapterStart[current.ci] ?? 0) + current.page);

  // the list remounts; keep the reader on the same page
  const keepPage = () => {
    restoreItem.current = currentItem();
    goToItem(restoreItem.current);
    setZoomed(false);
  };

  const changeMode = (m) => {
    if (m === mode) return;
    keepPage();
    setMode(m);
    storage.setItemAsync(MODE_KEY, m);
  };

  const changeDirection = (d) => {
    if (d === direction) return;
    keepPage();
    setDirection(d);
    saveDirection(storage, seriesSlug, d);
  };

  const changePanelPref = (name, v) => {
    if (name === 'start') goToItem(spot.item); // cambian los pasos de la página: se muestra desde el primero
    savePanelPref(name, v);
  };

  const changeMangaSide = (side) => {
    if (side === mangaSide) return;
    keepPage();
    setMangaSide(side);
    storage.setItemAsync(MANGA_SIDE_KEY, side);
  };

  const toggleRotation = () => {
    // Capture the page now: onLayout fires several times mid-rotation with transient sizes.
    restoreItem.current = currentItem();
    setZoomed(false);
    lockOrientation(!landscape);
    setLandscape(!landscape);
    storage.setItemAsync(READER_ORIENTATION_KEY, landscape ? 'portrait' : 'landscape');
  };


  const jumpTo = (page) => {
    if (paged) setZoomed(false); // la página de destino está sin zoom; la cascada entera conserva el suyo
    const item = chapterStart[current.ci] + page;
    goToItem(item);
    listRef.current?.scrollToIndex({ index: item, animated: false });
  };

  // done: se vio el final del capítulo.
  const reportPosition = ({ ci, page, total, done }) => {
    const prev = reported.current;
    if (prev.ci === ci && prev.page === page && prev.done === done) return;
    reported.current = { ci, page, done };
    setCurrent({ ci, page });
    savePage(storage, seriesSlug, chapters[ci].slug, { page, total, done });
    // Recién al ver la última página se cuenta el capítulo como leído (antes se
    // marcaba apenas se abría, así que el historial y "continuar" lo saltaban
    // aunque hubieran quedado hojas sin ver).
    if (done && !markedRef.current.has(chapters[ci].slug)) {
      markedRef.current.add(chapters[ci].slug);
      successFeedback();
      markReadMutation.mutate({
        seriesSlug,
        seriesTitle,
        cover,
        chapterSlug: chapters[ci].slug,
        chapterTitle: chapters[ci].title,
      });
    }
  };

  // Solo de a una página; la cascada usa onCascadeScroll. FlatList exige que esta función no cambie.
  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    const seen = viewableItems.find((v) => v.item?.type === 'page');
    if (seen) reportPosition({ ci: seen.item.ci, page: seen.item.page, total: seen.item.total, done: seen.item.last });
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60 }).current;

  const paged = mode !== 'vertical'; // de a una página por pantalla: libro y viñetas
  const ready = items.length > 0 && size && resumedIndex === index;
  const failed = results[0]?.isError;
  const pageW = size?.width;
  const pageH = size?.height;
  const layouts = ready && !paged ? cascadeLayouts(items, ratios, pageW, pageH) : null;
  const listKey = `${mode}-${rtl}-${index}-${pageW}`;
  const initialItem = Math.min(restoreItem.current, items.length - 1);

  // Al montar la lista arranca en initialItem: los toques avanzan desde ahí aunque aún no haya llegado un onScroll.
  useEffect(() => {
    if (layouts) scrollY.current = layouts[initialItem].offset;
  }, [listKey, !layouts]);

  const onCascadeScroll = (e) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
    const position = cascadePosition(items, layouts, scrollY.current, pageH);
    reportPosition({ ...position, total: pageCount(position.ci) });
  };
  // Con zoom, ZoomablePage mueve la lista (ver su prop scroll).
  const cascadeScroll = {
    get: () => scrollY.current,
    max: () => {
      const end = layouts[layouts.length - 1];
      return Math.max(end.offset + end.length - pageH, 0);
    },
    to: (offset) => {
      hideControls();
      scrollY.current = offset;
      listRef.current?.scrollToOffset({ offset, animated: false });
    },
  };
  const total = pageCount(current.ci);
  // Book mode keeps pages clear of the camera cutout: on top in portrait, on a side in landscape.
  const wide = pageW > size?.height;
  const insetX = paged && wide ? Math.max(insets.left, insets.right) : 0;
  const insetY = paged && !wide ? insets.top : 0;
  const barInsets = { paddingLeft: insets.left + 12, paddingRight: insets.right + 12 };

  const renderEndCard = (ci) => {
    const next = chapters[ci + 1];
    const nextLoaded = ci + 1 in chapterStart;
    return (
      <View style={[styles.endCard, { width: pageW, height: pageH }]}>
        <Text style={styles.endLabel}>Finalizado</Text>
        <Text style={styles.endTitle}>{chapters[ci].title}</Text>
        <View style={[styles.endDivider, { backgroundColor: c.primary }]} />
        {next ? (
          <>
            <Text style={styles.endLabel}>Siguiente</Text>
            <Text style={styles.endTitle}>{next.title}</Text>
            {nextLoaded ? (
              <Text style={styles.endHint}>
                <Ionicons name={!paged ? 'arrow-down' : rtl ? 'arrow-back' : 'arrow-forward'} size={13} /> Sigue{' '}
                {paged ? 'deslizando' : 'bajando'} para empezar
              </Text>
            ) : (
              <ActivityIndicator color={c.primary} style={{ marginTop: 16 }} />
            )}
          </>
        ) : (
          <Text style={styles.endHint}>No hay más números por ahora</Text>
        )}
      </View>
    );
  };

  const toggleControls = () => setControlsVisible((v) => !v);
  const hideControls = () => setControlsVisible(false);

  const rightward = rtl ? -1 : 1; // hacia dónde se pasa al tocar la derecha o deslizar hacia la izquierda

  // Las zonas de los costados (libro) o arriba/abajo (cascada) avanzan o retroceden;
  // el centro solo muestra/oculta los controles. EDGE es la fracción de cada lado.
  const EDGE = 0.3;

  const onPageTap = (x) => {
    setHint(false);
    if (x < pageW * EDGE) turnPage(-rightward);
    else if (x > pageW * (1 - EDGE)) turnPage(rightward);
    else toggleControls();
  };

  // Mientras no se sepa dónde están las viñetas (o si no se pudo), la página se ve entera.
  const stepsOf = (i) => {
    const panels = detected[nearby.indexOf(i)]?.data;
    const ratio = ratios[items[i].uri];
    if (!panels || !ratio) return [WHOLE_PAGE];
    return readingSteps(panels, ratio, {
      isCover: items[i].page === 0,
      rtl: manga,
      pageFirst: panelPrefs.start === 'page',
    });
  };

  // Las páginas vecinas ya esperan en el paso al que se llega: la primera viñeta al avanzar, la última al volver.
  const stepAt = (i, steps) => {
    if (i !== spot.item) return i < spot.item ? steps.length - 1 : 0;
    return spot.step === LAST_STEP ? steps.length - 1 : Math.min(spot.step, steps.length - 1);
  };

  const turnPanel = (dir) => {
    hideControls();
    setHint(false);
    const steps = stepsOf(spot.item);
    const step = stepAt(spot.item, steps) + dir;
    if (!wholePage && step >= 0 && step < steps.length) return setSpot({ item: spot.item, step });
    const item = Math.min(Math.max(spot.item + dir, 0), items.length - 1);
    if (item === spot.item) return;
    goToItem(item, dir > 0 ? 0 : LAST_STEP);
    listRef.current?.scrollToIndex({ index: item, animated: true });
  };

  const renderGuided = (item, i) => {
    const focusMs = PANEL_PREFS.speed.options[panelPrefs.speed].ms;
    const page = { width: pageW, height: pageH, focusMs, onTap: onPageTap, onSwipe: (dir) => turnPanel(dir * rightward) };
    if (item.type === 'end') {
      return (
        <ZoomablePage {...page} focus={NO_FOCUS}>
          {renderEndCard(item.ci)}
        </ZoomablePage>
      );
    }
    const viewW = pageW - insetX * 2;
    const viewH = pageH - insetY * 2;
    const steps = stepsOf(i);
    const zone = wholePage && i === spot.item ? WHOLE_PAGE : steps[stepAt(i, steps)];
    const frame = zone !== WHOLE_PAGE && zoneFrame(zone, ratios[item.uri], viewW, viewH);
    return (
      <ZoomablePage {...page} insetX={insetX} insetY={insetY} focus={frame ? frameFocus(frame, viewW, viewH) : NO_FOCUS}>
        <PageImage uri={item.uri} onRatio={saveRatio} style={{ width: '100%', height: '100%' }} />
        {frame && <Shade {...frame} opacity={PANEL_PREFS.shade.options[panelPrefs.shade].opacity} />}
      </ZoomablePage>
    );
  };

  const turnPage = (dir) => {
    if (guided) return turnPanel(dir);
    hideControls();
    if (!paged) {
      const offset = Math.max(scrollY.current + dir * pageH * TAP_SCROLL, 0);
      listRef.current?.scrollToOffset({ offset, animated: true });
      return;
    }
    const idx = Math.min(Math.max(currentItem() + dir, 0), items.length - 1);
    listRef.current?.scrollToIndex({ index: idx, animated: true });
  };

  const onCascadeTap = (x, y) => {
    setHint(false);
    if (y < size.height * EDGE) turnPage(-1);
    else if (y > size.height * (1 - EDGE)) turnPage(1);
    else toggleControls();
  };

  // Modo libro: cada página es su propio ZoomablePage (una sola en pantalla a la vez).
  // Modo cascada: las imágenes van sueltas y es la lista entera la que se envuelve en
  // un ZoomablePage más abajo, para que el pellizco agrande todas las páginas juntas.
  const list = (
    <FlatList
      key={listKey}
      ref={listRef}
      data={items}
      horizontal={paged}
      inverted={rtl}
      pagingEnabled={paged}
      scrollEnabled={!zoomed && !guided} // con zoom o en viñetas, el arrastre es de ZoomablePage
      showsHorizontalScrollIndicator={false}
      initialScrollIndex={initialItem}
      getItemLayout={(_, i) => (paged ? { length: pageW, offset: pageW * i, index: i } : layouts[i])}
      // Cuando una página de más arriba toma su alto real, lo que se está leyendo no se mueve.
      maintainVisibleContentPosition={paged ? undefined : { minIndexForVisible: 0 }}
      onScroll={paged ? undefined : onCascadeScroll}
      scrollEventThrottle={16} // con más, Android puede descartar la posición final
      onScrollBeginDrag={hideControls}
      keyExtractor={(item) => `${item.ci}-${item.type}-${item.page ?? ''}`}
      onViewableItemsChanged={paged ? onViewableItemsChanged : undefined}
      viewabilityConfig={viewabilityConfig}
      onEndReached={loadNext}
      onEndReachedThreshold={3}
      windowSize={5}
      renderItem={({ item, index: i }) =>
        guided ? (
          renderGuided(item, i)
        ) : item.type === 'end' ? (
          renderEndCard(item.ci)
        ) : paged ? (
          <ZoomablePage width={pageW} height={pageH} insetX={insetX} insetY={insetY} onTap={onPageTap} onZoomChange={setZoomed}>
            <PageImage uri={item.uri} onRatio={saveRatio} style={{ width: '100%', height: '100%' }} />
          </ZoomablePage>
        ) : (
          <PageImage
            uri={item.uri}
            onRatio={saveRatio}
            style={{ width: pageW, height: layouts[chapterStart[item.ci] + item.page].length }}
          />
        )
      }
    />
  );

  return (
    <View style={styles.container} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <StatusBar style="light" hidden={!controlsVisible} />
      {failed ? (
        <Text style={styles.error}>No se pudo cargar el número.</Text>
      ) : !ready ? (
        <View style={styles.loadingPage}>
          <Skeleton style={styles.loadingPageSkeleton} />
        </View>
      ) : paged ? (
        list
      ) : (
        <ZoomablePage
          key={listKey} // al rotar, la lista se monta de nuevo y el zoom vuelve a 1
          width={size.width}
          height={size.height}
          scroll={cascadeScroll}
          onTap={onCascadeTap}
          onZoomChange={setZoomed}
        >
          {list}
        </ZoomablePage>
      )}

      {ready && hint && (paged ? (
        <>
          <View style={[styles.hintZoneV, styles.hintZoneBack, rtl ? { right: 0 } : { left: 0 }]} pointerEvents="none">
            <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={20} color={styles.hintTextBack.color} />
            <Text style={styles.hintTextBack}>Retroceder</Text>
          </View>
          <View style={[styles.hintZoneV, styles.hintZoneNext, rtl ? { left: 0 } : { right: 0 }]} pointerEvents="none">
            <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={20} color={styles.hintTextNext.color} />
            <Text style={styles.hintTextNext}>Avanzar</Text>
          </View>
        </>
      ) : (
        <>
          <View style={[styles.hintZoneH, styles.hintZoneBack, { top: 0 }]} pointerEvents="none">
            <Ionicons name="chevron-up" size={20} color={styles.hintTextBack.color} />
            <Text style={styles.hintTextBack}>Retroceder</Text>
          </View>
          <View style={[styles.hintZoneH, styles.hintZoneNext, { bottom: 0 }]} pointerEvents="none">
            <Text style={styles.hintTextNext}>Avanzar</Text>
            <Ionicons name="chevron-down" size={20} color={styles.hintTextNext.color} />
          </View>
        </>
      ))}

      {controlsVisible && (
        <>
          <View style={[styles.topBar, barInsets, { paddingTop: insets.top + 8 }]}>
            <Pressable
              onPress={() => navigation.goBack()}
              style={styles.iconBtn}
              hitSlop={10}
              accessibilityLabel="Volver"
            >
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </Pressable>
            <View style={{ flex: 1, marginHorizontal: 8 }}>
              <Text style={styles.topTitle} numberOfLines={1}>
                {currentChapter.title}
              </Text>
              {total > 0 && (
                <Text style={styles.topSubtitle}>
                  Página {current.page + 1} de {total}
                </Text>
              )}
            </View>
          </View>

          <View style={[styles.bottomBar, barInsets, { paddingBottom: insets.bottom + 8 }]}>
            {settingsOpen && (
              <ScrollView style={[styles.settings, { maxHeight: pageH * 0.45 }]} contentContainerStyle={styles.settingsContent}>
                <Text style={styles.settingsLabel}>Modo de lectura</Text>
                <Segment options={MODES} value={mode} onChange={changeMode} />
                <Text style={styles.settingsHint}>{MODES[mode].hint}</Text>
                <Text style={styles.settingsLabel}>Sentido de esta serie</Text>
                <Segment options={DIRECTIONS} value={direction} onChange={changeDirection} />
                <Text style={styles.settingsHint}>
                  {paged ? DIRECTIONS[direction].hint : 'En Cascada se lee hacia abajo en los dos sentidos.'}
                </Text>
                {manga && paged && (
                  <>
                    <Text style={styles.settingsLabel}>Para avanzar, toca</Text>
                    <Segment options={MANGA_SIDES} value={mangaSide} onChange={changeMangaSide} />
                    <Text style={styles.settingsHint}>{MANGA_SIDES[mangaSide].hint} Vale para todos tus mangas.</Text>
                  </>
                )}
                {guided &&
                  Object.entries(PANEL_PREFS).map(([name, { title, options }]) => (
                    <View key={name} style={styles.settingsGroup}>
                      <Text style={styles.settingsLabel}>{title}</Text>
                      <Segment options={options} value={panelPrefs[name]} onChange={(v) => changePanelPref(name, v)} />
                    </View>
                  ))}
                <Text style={styles.settingsLabel}>Zoom</Text>
                <Text style={styles.settingsHint}>
                  Pellizca o toca dos veces una página para acercar. Arrastra para moverte y toca dos veces para volver.
                </Text>
              </ScrollView>
            )}

            {total > 0 && (
              <View style={[styles.timelineRow, rtl && { flexDirection: 'row-reverse' }]}>
                <Pressable
                  disabled={current.ci <= 0}
                  onPress={() => goTo(current.ci - 1)}
                  style={[styles.roundBtn, current.ci <= 0 && styles.disabled]}
                  accessibilityLabel="Número anterior"
                >
                  <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={22} color="#fff" />
                </Pressable>
                <PageTimeline page={current.page} total={total} rtl={rtl} onChange={jumpTo} />
                <Pressable
                  disabled={current.ci >= chapters.length - 1}
                  onPress={() => goTo(current.ci + 1)}
                  style={[styles.roundBtn, current.ci >= chapters.length - 1 && styles.disabled]}
                  accessibilityLabel="Número siguiente"
                >
                  <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={22} color="#fff" />
                </Pressable>
              </View>
            )}

            <View style={styles.actionsRow}>
              <ActionButton
                icon={settingsOpen ? 'close' : 'settings-outline'}
                label="Ajustes"
                active={settingsOpen}
                onPress={() => setSettingsOpen((o) => !o)}
              />
              <ActionButton
                icon={MODES[mode].icon}
                label={MODES[mode].label}
                onPress={() => {
                  const modes = Object.keys(MODES);
                  changeMode(modes[(modes.indexOf(mode) + 1) % modes.length]);
                }}
              />
              {guided && (
                <ActionButton
                  icon={wholePage ? 'contract' : 'expand'}
                  label={wholePage ? 'Ver viñeta' : 'Ver página'}
                  onPress={() => setWholePage((w) => !w)}
                />
              )}
              <ActionButton
                icon={READER_ORIENTATIONS[landscape ? 'portrait' : 'landscape'].icon}
                label={READER_ORIENTATIONS[landscape ? 'portrait' : 'landscape'].label}
                onPress={toggleRotation}
              />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

// Oscurece la página alrededor de la viñeta.
function Shade({ left, top, width, height, opacity }) {
  return (
    <View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      <View style={[styles.shade, { left: 0, right: 0, top: 0, height: top }]} />
      <View style={[styles.shade, { left: 0, right: 0, top: top + height, bottom: 0 }]} />
      <View style={[styles.shade, { left: 0, width: left, top, height }]} />
      <View style={[styles.shade, { left: left + width, right: 0, top, height }]} />
    </View>
  );
}

function Segment({ options, value, onChange }) {
  const { colors: c } = useTheme();
  return (
    <View style={styles.segment}>
      {Object.entries(options).map(([key, o]) => (
        <Pressable
          key={key}
          onPress={() => onChange(key)}
          style={[styles.segmentBtn, value === key && { backgroundColor: c.primary }]}
          accessibilityRole="button"
          accessibilityState={{ selected: value === key }}
        >
          {o.icon && <Ionicons name={o.icon} size={16} color={value === key ? c.onPrimary : '#fff'} />}
          <Text style={[styles.segmentText, value === key && { color: c.onPrimary }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function ActionButton({ icon, label, active, onPress }) {
  return (
    <Pressable onPress={onPress} style={[styles.actionBtn, active && styles.actionBtnActive]} accessibilityRole="button">
      <Ionicons name={icon} size={20} color="#fff" />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  error: { color: '#f66', textAlign: 'center', marginTop: 120 },
  shade: { position: 'absolute', backgroundColor: '#000' },
  loadingPage: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadingPageSkeleton: { width: '80%', aspectRatio: 2 / 3, borderRadius: 8, backgroundColor: '#242424' },
  disabled: { opacity: 0.35 },
  endCard: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32, gap: 6 },
  endLabel: { color: '#888', fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  endTitle: { color: '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center' },
  endDivider: { width: 48, height: 2, marginVertical: 24 },
  endHint: { color: '#777', fontSize: 13, marginTop: 20 },
  hintZoneV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '30%',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  hintZoneH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: '30%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  // Fondo de color opaco (no blanco translúcido): sobre una página de cómic a color,
  // un texto blanco con poco fondo se pierde. El color también distingue a simple
  // vista cuál lado avanza y cuál retrocede.
  hintZoneBack: { backgroundColor: 'rgba(216, 27, 96, 0.55)' },
  hintZoneNext: { backgroundColor: 'rgba(255, 196, 0, 0.6)' },
  hintTextBack: { color: '#fff', fontSize: 13, fontWeight: '700' },
  hintTextNext: { color: '#1a1a1a', fontSize: 13, fontWeight: '700' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.85)',
  },
  iconBtn: { padding: 6 },
  topTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
  topSubtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 2 },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 10,
    gap: 10,
    backgroundColor: 'rgba(0,0,0,0.85)',
  },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1f1f1f',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionBtn: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: 10 },
  actionBtnActive: { backgroundColor: '#1f1f1f' },
  actionText: { color: '#ddd', fontSize: 12, fontWeight: '600' },
  settings: {
    backgroundColor: '#1b1b1b',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2a2a2a',
  },
  settingsContent: { padding: 16, gap: 8 },
  settingsGroup: { gap: 8 },
  settingsLabel: { color: '#aaa', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginTop: 4 },
  settingsHint: { color: '#888', fontSize: 13, lineHeight: 18 },
  segment: { flexDirection: 'row', backgroundColor: '#111', borderRadius: 10, padding: 4, gap: 4 },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  segmentText: { color: '#fff', fontWeight: '600' },
});
