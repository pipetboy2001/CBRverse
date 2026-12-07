import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

export function useCatalogQuery(q) {
  return useInfiniteQuery({
    queryKey: ['catalog', q],
    queryFn: ({ pageParam }) => api.getCatalog(q, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => (lastPage.hasNext ? pages.length + 1 : undefined),
  });
}

export function useSeriesQuery(slug, token) {
  return useQuery({
    queryKey: ['series', slug, token || null],
    queryFn: () => api.getSeries(slug, token),
    enabled: !!slug,
  });
}

export function useChapterQuery(seriesSlug, chapterSlug) {
  return useQuery({
    queryKey: ['chapter', seriesSlug, chapterSlug],
    queryFn: () => api.getChapter(seriesSlug, chapterSlug),
    enabled: !!seriesSlug && !!chapterSlug,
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['library'] });
      queryClient.invalidateQueries({ queryKey: ['series'] });
    },
  });
}

export function useLoginMutation() {
  return useMutation({ mutationFn: ({ email, password }) => api.login(email, password) });
}

export function useRegisterMutation() {
  return useMutation({ mutationFn: ({ email, password }) => api.register(email, password) });
}
