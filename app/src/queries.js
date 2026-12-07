import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

export function useCatalogQuery(q, page) {
  return useQuery({
    queryKey: ['catalog', q, page],
    queryFn: () => api.getCatalog(q, page),
    placeholderData: (previousData) => previousData,
  });
}

export function useSeriesQuery(slug, token) {
  return useQuery({
    queryKey: ['series', slug, token || null],
    queryFn: () => api.getSeries(slug, token),
    enabled: !!slug,
  });
}

export const chapterQuery = (seriesSlug, chapterSlug) => ({
  queryKey: ['chapter', seriesSlug, chapterSlug],
  queryFn: () => api.getChapter(seriesSlug, chapterSlug),
  enabled: !!seriesSlug && !!chapterSlug,
});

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

export function useMarkUnreadMutation(token) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ seriesSlug, chapterSlug }) => api.markUnread(token, seriesSlug, chapterSlug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['library'] });
      queryClient.invalidateQueries({ queryKey: ['series'] });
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

export function useLoginMutation() {
  return useMutation({ mutationFn: ({ email, password }) => api.login(email, password) });
}

export function useRegisterMutation() {
  return useMutation({ mutationFn: ({ email, password }) => api.register(email, password) });
}
