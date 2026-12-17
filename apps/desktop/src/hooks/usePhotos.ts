import { useCallback, useEffect, useState } from 'react';
import { request } from '../services/api';
import type { Photo, PhotoPage } from '../types/api';

export function usePhotos(libraryId: string, revision: string) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (offset: number, signal?: AbortSignal) => {
    setLoading(true);
    try {
      const page = await request<PhotoPage>(`/api/libraries/${libraryId}/photos?offset=${offset}&limit=100`, { signal });
      setPhotos(previous => offset === 0 ? page.items : [...previous, ...page.items.filter(p => !previous.some(old => old.id === p.id))]);
      setTotal(page.total); setError('');
    } catch (e) { if (!signal?.aborted) setError(e instanceof Error ? e.message : 'Could not load photos.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [libraryId]);
  useEffect(() => {
    const abort = new AbortController();
    void load(0, abort.signal);
    return () => abort.abort();
  }, [load, revision]);
  return { photos, total, loading, error, loadMore: () => load(photos.length), retry: () => load(0) };
}
