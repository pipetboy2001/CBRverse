import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import ComicFormats from '../modules/comic-formats';
import * as api from './api';
import { LOCAL_SUPPORTED, deleteLocalSeries, isLocal, listLocal } from './localComics';
import { getDownloadedChapterSlugs, listDownloads, deleteDownloadedSeries, loadPending, savePending } from './downloads';
import { createDownloadQueue } from './downloadQueue';
import { successFeedback } from './haptics';
import { queryClient } from './queryClient';

// Último release publicado: se pide al abrir la app y al volver a ella. Solo en Android, donde se instala
// el APK del release. staleTime: GitHub limita las consultas sin cuenta a 60 por hora por IP.
export function useLatestReleaseQuery() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') queryClient.refetchQueries({ queryKey: ['latestRelease'], type: 'active', stale: true });
    });
    return () => sub.remove();
  }, [queryClient]);
  return useQuery({
    queryKey: ['latestRelease'],
    queryFn: api.getLatestRelease,
    enabled: Platform.OS === 'android',
    staleTime: 15 * 60 * 1000,
  });
}

export function useCatalogQuery(q, page, filter, source, order) {
  return useQuery({
    queryKey: ['catalog', q, page, filter, source, order],
    queryFn: () => api.getCatalog(q, page, filter, source, order),
    enabled: !!source,
    // Al cambiar de filtro u orden sigue a la vista lo anterior; al cambiar de página o de fuente no, porque
    // parecería lo nuevo.
    placeholderData: (previousData, previousQuery) => {
      const [, , previousPage, , previousSource] = previousQuery?.queryKey ?? [];
      return previousPage === page && previousSource === source ? previousData : undefined;
    },
  });
}

// staleTime de una serie: si no se supo qué está leído, se vuelve a pedir en la próxima visita.
export const freshFor = (ms) => (query) => (query.state.data?.readsUnknown ? 0 : ms);

export const seriesQuery = (slug, token) => ({
  queryKey: ['series', slug, token || null],
  queryFn: () => api.getSeries(slug, token),
  enabled: !!slug,
});

// Where to resume: the first unread issue after the furthest one read, else any skipped one; -1 when all are read.
export const nextUnread = ({ chapters, readSlugs }) => {
  const read = chapters.map((ch) => readSlugs.includes(ch.slug));
  const after = read.indexOf(false, read.lastIndexOf(true) + 1);
  return after !== -1 ? after : read.indexOf(false);
};

// El último capítulo abierto, si no se terminó, pisa el cálculo por leídos: si no, "Continuar" manda
// al primero sin leer de la serie en vez de a donde realmente se quedó.
export const resumeIndex = (series, lastChapterSlug) => {
  const last = series.chapters.findIndex((ch) => ch.slug === lastChapterSlug);
  return last !== -1 && !series.readSlugs.includes(lastChapterSlug) ? last : nextUnread(series);
};

export function useSeriesQuery(slug, token) {
  return useQuery(seriesQuery(slug, token));
}

export const chapterQuery = (seriesSlug, chapterSlug) => ({
  queryKey: ['chapter', seriesSlug, chapterSlug],
  queryFn: () => api.getChapter(seriesSlug, chapterSlug),
  enabled: !!seriesSlug && !!chapterSlug,
});

// Viñetas de una página, para el modo Viñetas. Si falla se muestra la página entera.
export const panelsQuery = (uri, rtl) => ({
  queryKey: ['panels', uri, rtl],
  queryFn: () => ComicFormats.detectPanels(uri, rtl),
  staleTime: Infinity,
  retry: false,
});

export function useLocalComicsQuery() {
  return useQuery({ queryKey: ['local'], queryFn: listLocal, enabled: LOCAL_SUPPORTED });
}

export function useDeleteLocalMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteLocalSeries,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['local'] }),
  });
}

export function useLibraryQuery(token) {
  return useQuery({
    queryKey: ['library', token],
    queryFn: () => api.getLibrary(token),
    enabled: !!token,
  });
}

export function useMarkReadMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.markRead(token, payload),
    onSuccess: (_, { seriesSlug }) => {
      queryClient.invalidateQueries({ queryKey: [isLocal(seriesSlug) ? 'local' : 'library'] });
      queryClient.invalidateQueries({ queryKey: ['series', seriesSlug] });
    },
  });
}

export function useMarkUnreadMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ seriesSlug, chapterSlug }) => api.markUnread(token, seriesSlug, chapterSlug),
    onSuccess: (_, { seriesSlug }) => {
      queryClient.invalidateQueries({ queryKey: [isLocal(seriesSlug) ? 'local' : 'library'] });
      queryClient.invalidateQueries({ queryKey: ['series', seriesSlug] });
    },
  });
}

// Borra una serie del historial (leídos y "abierta"); no borra el cómic ni lo descargado.
export function useRemoveFromHistoryMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (seriesSlug) => api.removeFromHistory(token, seriesSlug),
    onSuccess: (_, seriesSlug) => {
      queryClient.invalidateQueries({ queryKey: [isLocal(seriesSlug) ? 'local' : 'library'] });
      queryClient.invalidateQueries({ queryKey: ['series', seriesSlug] });
    },
  });
}

const onChapterSaved = () => {
  queryClient.invalidateQueries({ queryKey: ['downloads'] });
  if (!downloadQueue.getItems().some((i) => i.status !== 'failed')) successFeedback(); // una vez, no por capítulo
};
export const downloadQueue = createDownloadQueue(api.downloadChapter, onChapterSaved, savePending);

// Al abrir la app retoma lo que faltaba, y al volver a ella reintenta lo que falló: Android puede cortar las
// descargas mientras está en segundo plano.
export function useResumeDownloads() {
  useEffect(() => {
    downloadQueue.restore(loadPending());
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') downloadQueue.retryFailed();
    });
    return () => sub.remove();
  }, []);
}

export const useDownloadItems = () => useSyncExternalStore(downloadQueue.subscribe, downloadQueue.getItems);

// El capítulo en la cola, o undefined. Solo vuelve a dibujar cuando cambia ese capítulo.
export const useDownloadItem = (seriesSlug, chapterSlug) =>
  useSyncExternalStore(downloadQueue.subscribe, () => downloadQueue.find(seriesSlug, chapterSlug));

const NONE = new Set();
const toSet = (slugs) => new Set(slugs);

export function useDownloadedSlugs(seriesSlug) {
  const { data = NONE } = useQuery({
    queryKey: ['downloads', seriesSlug],
    queryFn: () => getDownloadedChapterSlugs(seriesSlug),
    select: toSet,
  });
  return data;
}

// Para la pantalla de Ajustes > Descargas.
export function useDownloadsQuery() {
  return useQuery({ queryKey: ['downloads'], queryFn: listDownloads });
}

export function useDeleteDownloadedSeriesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteDownloadedSeries,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['downloads'] }),
  });
}

// Se llama al abrir un capítulo, terminado o no, para que la serie suba al historial.
export function useTouchSeriesOpenMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.touchSeriesOpen(token, payload),
    onSuccess: (_, { seriesSlug }) => {
      queryClient.invalidateQueries({ queryKey: [isLocal(seriesSlug) ? 'local' : 'library'] });
    },
  });
}

// Every user has this list; the bookmark button saves to it.
export const DEFAULT_LIST = 'Mi lista';
export const sortLists = (tags) => [
  ...tags.filter((t) => t.name === DEFAULT_LIST),
  ...tags.filter((t) => t.name !== DEFAULT_LIST),
];

export function useTagsQuery(token, seriesSlug) {
  return useQuery({
    queryKey: ['tags', token, seriesSlug || null],
    queryFn: () => api.getTags(token, seriesSlug),
    enabled: !!token,
  });
}

export function useTagDetailQuery(token, tagId) {
  return useQuery({
    queryKey: ['tag', token, tagId],
    queryFn: () => api.getTagDetail(token, tagId),
    enabled: !!token && !!tagId,
  });
}

export function useCreateTagMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name) => api.createTag(token, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tags'] }),
  });
}

export function useRenameTagMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tagId, name }) => api.renameTag(token, tagId, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tags'] }),
  });
}

export function useDeleteTagMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tagId) => api.deleteTag(token, tagId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tags'] }),
  });
}

export function useToggleTagSeriesMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tagId, add, series }) =>
      add
        ? api.addSeriesToTag(token, tagId, series)
        : api.removeSeriesFromTag(token, tagId, series.seriesSlug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['tag'] });
    },
  });
}

export function useAccountQuery(token) {
  return useQuery({
    queryKey: ['account', token],
    queryFn: () => api.getAccount(token),
    enabled: !!token,
  });
}

export function useChangePasswordMutation(token) {
  return useMutation({ mutationFn: (values) => api.changePassword(token, values) });
}

export function useDeleteAccountMutation(token) {
  return useMutation({ mutationFn: (password) => api.deleteAccount(token, password) });
}

export function useForgotPasswordMutation() {
  return useMutation({ mutationFn: api.forgotPassword });
}

export function useResetPasswordMutation() {
  return useMutation({ mutationFn: api.resetPassword });
}

export function useLoginMutation() {
  return useMutation({ mutationFn: ({ email, password }) => api.login(email, password) });
}

export function useRegisterMutation() {
  return useMutation({ mutationFn: ({ email, password }) => api.register(email, password) });
}
