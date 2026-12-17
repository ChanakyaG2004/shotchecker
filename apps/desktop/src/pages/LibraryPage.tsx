import { IndexProgress } from '../components/IndexProgress';
import { useLibrary } from '../hooks/useLibrary';
import type { Library, Photo } from '../types/api';
import { usePhotos } from '../hooks/usePhotos';
import { PhotoGrid } from '../components/PhotoGrid';
import { useState } from 'react';
import { useSearch } from '../hooks/useSearch';
import { SearchBar } from '../components/SearchBar';
import { PhotoDetail } from '../components/PhotoDetail';
import { request } from '../services/api';

export function LibraryPage({ initial, onBack }: { initial: Library; onBack: () => void }) {
  const { library, job, error, starting, start, cancel } = useLibrary(initial);
  const gallery = usePhotos(library.id, `${library.photo_count}:${library.last_indexed_at}`);
  const search = useSearch(library.id);
  const [selected, setSelected] = useState<Photo | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  async function removeLibrary() {
    setRemoving(true);
    try { await request(`/api/libraries/${library.id}`, { method: 'DELETE' }); onBack(); }
    catch (e) { setRemoveError(e instanceof Error ? e.message : 'Could not remove library.'); setRemoving(false); }
  }
  return <>
    <button onClick={onBack}>← My Libraries</button>
    <div className="page-heading"><div><h1>{library.name}</h1><p className="muted">{library.photo_count.toLocaleString()} indexed photos</p><p className="path">{library.folder_path}</p></div>
      <button className="primary" onClick={() => void start()} disabled={starting || !!library.active_job_id}>{starting ? 'Starting…' : 'Reindex'}</button></div>
    {error && <p role="alert" className="error">{error}</p>}
    {removeError && <p role="alert" className="error">{removeError}</p>}
    {job && <IndexProgress job={job} onCancel={() => void cancel()} />}
    {gallery.error && <p className="error" role="alert">{gallery.error} <button onClick={() => void gallery.retry()}>Retry</button></p>}
    <SearchBar busy={search.busy} onSearch={(query, mode) => void search.search(query, mode)} onClear={search.clear} hasResults={!!search.result} />
    {search.error && <p className="error" role="alert">{search.error}</p>}
    {search.busy && <p className="muted" role="status">Searching your library…</p>}
    {search.result && <p className="muted" role="status">{search.result.mode === 'filename' ? `${search.result.results.length} of ${search.result.total_matches ?? search.result.results.length} filename matches` : `${search.result.results.length} closest photos`} for “{search.result.query}” · {Math.round(search.result.duration_ms)} ms · {search.result.searched_photos} photos searched</p>}
    <div aria-busy={search.busy}><PhotoGrid photos={search.result?.results ?? gallery.photos} onSelect={setSelected} /></div>
    {!search.result && gallery.loading && <p role="status">Loading photos…</p>}
    {!search.result && gallery.photos.length < gallery.total && <button disabled={gallery.loading} onClick={() => void gallery.loadMore()}>Load more photos</button>}
    {search.result?.results.length === 0 && <div className="empty"><h2>{search.result.searched_photos ? 'No matching filenames' : 'No searchable photos yet'}</h2><p>{search.result.searched_photos ? 'Try a shorter part of the filename, or switch to Description to search what is in the photo.' : 'Index this library to search it.'}</p></div>}
    {selected && <PhotoDetail photo={selected} onClose={() => setSelected(null)} />}
    {!library.photo_count && !library.active_job_id && <div className="empty"><h2>Ready when you are</h2><p>Click Reindex to discover photos in this folder.</p></div>}
    <details className="library-settings"><summary>Library settings</summary><p>Remove this library and its index from ShotCheck. Original photos stay in their folder.</p><button disabled={!!library.active_job_id || removing} onClick={() => void removeLibrary()}>{removing ? 'Removing…' : 'Remove Library'}</button></details>
  </>;
}
