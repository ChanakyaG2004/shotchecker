import { useCallback, useEffect, useState } from 'react';
import { request } from '../services/api';
import type { IndexJob, Library } from '../types/api';

export function useLibrary(initial: Library) {
  const [library, setLibrary] = useState(initial);
  const [job, setJob] = useState<IndexJob | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const refresh = useCallback(async () => {
    const next = await request<Library>(`/api/libraries/${initial.id}`);
    setLibrary(next);
    return next;
  }, [initial.id]);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await request<Library>(`/api/libraries/${initial.id}`);
        if (!active) return;
        setLibrary(next);
        if (next.latest_job_id) {
          const progress = await request<IndexJob>(`/api/index-jobs/${next.latest_job_id}`);
          if (active) setJob(progress);
        }
        setError('');
      } catch (e) { if (active) setError(e instanceof Error ? e.message : 'Backend unavailable. Retrying…'); }
      finally { if (active) timer = setTimeout(() => void poll(), 1000); }
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [initial.id]);
  async function start() {
    setStarting(true); setError('');
    try {
      const result = await request<{ job_id: string }>(`/api/libraries/${initial.id}/index`, { method: 'POST' });
      setJob(await request<IndexJob>(`/api/index-jobs/${result.job_id}`));
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start indexing.'); }
    finally { setStarting(false); }
  }
  async function cancel() {
    if (!job) return;
    try { await request(`/api/index-jobs/${job.id}/cancel`, { method: 'POST' }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not cancel indexing.'); }
  }
  return { library, job, error, starting, start, cancel };
}
