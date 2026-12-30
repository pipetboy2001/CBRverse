// Lo que Biblioteca necesita saber de las series guardadas: cuáles tienen números nuevos y cuáles se
// pueden seguir leyendo. Guardar es seguir una serie; lo leído sin guardar queda solo en Historial.
import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSavedSeries } from './api';
import { isLocal } from './localComics';
import { countNew, loadKnown, startFollowing } from './follow';
import { loadLastChapterSlug } from './readingProgress';
import { resumeIndex, seriesQuery, useLibraryQuery, useLocalComicsQuery } from './queries';
import { useAuth, storage } from './AuthContext';

const CHECK_EVERY = 60 * 60 * 1000; // cada serie se vuelve a consultar como mucho una vez por hora
const MAX_CONTINUE = 15;

const freshSeriesQuery = (slug, token) => ({ ...seriesQuery(slug, token), staleTime: CHECK_EVERY });

// Sin conexión no se sabe qué está leído, así que no se marca nada.
const knownQuery = (slug, series) => ({
  queryKey: ['known', slug],
  queryFn: () => loadKnown(storage, slug, series.chapters),
  enabled: !!series && !series.offline && !isLocal(slug),
  staleTime: Infinity,
});

export const lastChapterQuery = (slug) => ({
  queryKey: ['lastChapter', slug],
  queryFn: () => loadLastChapterSlug(storage, slug),
});

const newCount = (series, known) => (series && !series.offline && known ? countNew(series, known) : 0);

export function useNewCount(slug) {
  const { token } = useAuth();
  const { data: series } = useQuery(freshSeriesQuery(slug, token));
  const { data: known } = useQuery(knownQuery(slug, series));
  return newCount(series, known);
}

// Se llama al guardar una serie que no estaba en ninguna lista.
export function useStartFollowing() {
  const queryClient = useQueryClient();
  return async (series) =>
    queryClient.setQueryData(['known', series.slug], await startFollowing(storage, series.slug, series.chapters));
}

// Series guardadas (o importadas) ya empezadas y con algo pendiente; primero las que tienen números nuevos.
// Mientras una se consulta, va sin `series`. Una terminada vuelve sola cuando sale otro número.
export function useContinueReading() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const { data: saved = [] } = useQuery({
    queryKey: ['tags', token, { allSeries: true }],
    queryFn: () => getSavedSeries(token),
    enabled: !!token,
  });
  const { data: history = [] } = useLibraryQuery(token);
  const { data: local = [] } = useLocalComicsQuery();

  const savedSlugs = new Set(saved.map((s) => s.slug));
  const started = [...history.filter((s) => savedSlugs.has(s.slug)), ...local.filter((s) => s.lastReadAt)]
    .sort((a, b) => new Date(b.lastReadAt) - new Date(a.lastReadAt))
    .slice(0, MAX_CONTINUE);

  const series = useQueries({ queries: started.map((s) => freshSeriesQuery(s.slug, token)) });
  const known = useQueries({ queries: started.map((s, i) => knownQuery(s.slug, series[i].data)) });
  const last = useQueries({ queries: started.map((s) => lastChapterQuery(s.slug)) });

  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ['lastChapter'] });
      queryClient.refetchQueries({ queryKey: ['series'], type: 'active', stale: true });
    }, [queryClient])
  );

  return started
    .map((s, i) => ({
      slug: s.slug,
      title: s.title,
      cover: s.cover,
      failed: series[i].isError,
      series: series[i].data,
      index: series[i].data ? resumeIndex(series[i].data, last[i].data) : null,
      newCount: newCount(series[i].data, known[i].data),
    }))
    .filter((s) => !s.failed && s.index !== -1)
    .sort((a, b) => (b.newCount > 0) - (a.newCount > 0));
}
