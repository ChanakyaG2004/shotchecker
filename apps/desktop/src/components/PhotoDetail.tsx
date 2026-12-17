import { useEffect, useRef, useState } from 'react';
import type { Photo } from '../types/api';
import { LocalImage } from './LocalImage';

export function PhotoDetail({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  async function reveal() {
    try { await window.shotcheck.revealPhoto(photo.id); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not reveal photo.'); }
  }
  return <dialog ref={ref} className="photo-detail" onCancel={onClose} aria-labelledby="photo-title" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="detail-toolbar"><h2 id="photo-title">{photo.filename}</h2><button onClick={onClose} aria-label="Close preview">✕</button></div>
    <LocalImage path={photo.preview_url} alt={photo.filename} eager />
    <div className="detail-footer"><div><p>{photo.width} × {photo.height}{photo.score != null && ` · Similarity ${photo.score.toFixed(3)}`}</p><p className="path" title={photo.original_path}>{photo.original_path}</p></div>
      <button className="primary" onClick={() => void reveal()}>Reveal in Finder</button></div>
    {error && <p className="error" role="alert">{error}</p>}
  </dialog>;
}
