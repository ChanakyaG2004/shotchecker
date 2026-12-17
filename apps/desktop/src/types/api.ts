export interface Library {
  id: string; name: string; folder_path: string;
  created_at: string; updated_at: string; last_indexed_at: string | null;
  photo_count: number; index_status: string | null; active_job_id: string | null; latest_job_id: string | null;
}

export type JobStatus = 'queued' | 'scanning' | 'indexing' | 'completed' | 'failed' | 'cancelled';
export interface IndexJob {
  id: string; library_id: string; status: JobStatus;
  total_files: number; processed_files: number; indexed_files: number;
  skipped_files: number; failed_files: number; new_files: number; updated_files: number; deleted_files: number;
  started_at: string | null; completed_at: string | null;
  error_message: string | null; duration_seconds: number | null;
}

export interface Photo {
  id: string; filename: string; original_path: string; width: number; height: number;
  thumbnail_url: string; preview_url: string; score?: number | null;
}
export interface PhotoPage { items: Photo[]; total: number; offset: number; limit: number }
export type SearchMode = 'semantic' | 'filename';
export interface SearchResponse { query: string; results: Photo[]; searched_photos: number; duration_ms: number; mode?: SearchMode; total_matches?: number | null }
