import type { Photo } from '../types/api';
import { LocalImage } from './LocalImage';

export function PhotoGrid({ photos, onSelect }: { photos: Photo[]; onSelect?: (photo: Photo) => void }) {
  return <div className="photo-grid">{photos.map(photo => <button key={photo.id} className="photo-card" onClick={() => onSelect?.(photo)} aria-label={`Preview ${photo.filename}`}>
    <LocalImage path={photo.thumbnail_url} alt={photo.filename} />
    <div className="photo-caption"><span title={photo.filename}>{photo.filename}</span>{photo.score != null && <small title="Similarity score, not a confidence percentage">{photo.score.toFixed(3)}</small>}</div>
  </button>)}</div>;
}
