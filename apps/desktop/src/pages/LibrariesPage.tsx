import { useCallback, useEffect, useState } from 'react';
import { LibraryCard } from '../components/LibraryCard';
import { request } from '../services/api';
import type { Library } from '../types/api';

export function LibrariesPage({ onOpen }: { onOpen: (library: Library) => void }) {
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try { setLibraries(await request<Library[]>('/api/libraries')); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load libraries.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 3000);
    return () => clearInterval(timer);
  }, [refresh]);
  async function addLibrary() {
    setAdding(true); setError('');
    try {
      const folder = await window.shotcheck.selectFolder();
      if (!folder) return;
      await request<Library>('/api/libraries', { method: 'POST', body: JSON.stringify({ folder_path: folder }) });
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not add library.'); }
    finally { setAdding(false); }
  }
  return <>
    <p className="eyebrow">YOUR PHOTOS. ON YOUR MAC.</p>
    <div className="page-heading"><div><h1>My Libraries</h1><p className="muted">A home for your shoots. Find the moment you remember.</p></div>
      <button className="primary" onClick={() => void addLibrary()} disabled={adding}>{adding ? 'Adding…' : '+ Add Library'}</button></div>
    {error && <div className="error" role="alert">{error} <button onClick={() => void refresh()}>Retry</button></div>}
    {loading ? <p role="status">Loading libraries…</p> : libraries.length ?
      <div className="library-grid">{libraries.map(library => <LibraryCard key={library.id} library={library} onOpen={onOpen} />)}</div> :
      <div className="empty"><span className="folder-icon">▱</span><h2>Your first shoot starts here</h2><p>Add a folder of photos to your local library.</p><p className="muted">Your originals stay exactly where they are.</p></div>}
  </>;
}
