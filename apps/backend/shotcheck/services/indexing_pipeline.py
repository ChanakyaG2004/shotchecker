import logging
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps
from sqlalchemy import delete, select

from shotcheck.db.database import Database
from shotcheck.db.models import Embedding, IndexingJob, Photo, utcnow
from shotcheck.services.embedding_codec import serialize
from shotcheck.services.embedding_service import EmbeddingService
from shotcheck.services.image_loader import open_photo
from shotcheck.services.scanner import PhotoMetadata
from shotcheck.services.thumbnail_service import ThumbnailService

logger = logging.getLogger(__name__)


@dataclass
class PreparedPhoto:
    source: PhotoMetadata
    image: Image.Image
    width: int
    height: int
    thumbnail: Path


class IndexingPipeline:
    def __init__(
        self, database: Database, thumbnails: ThumbnailService, embeddings: EmbeddingService
    ):
        self.database, self.thumbnails, self.embeddings = database, thumbnails, embeddings

    def process_batch(self, job_id: str, library_id: str, sources: list[PhotoMetadata]) -> None:
        prepared: list[PreparedPhoto] = []
        failed: list[PhotoMetadata] = []
        try:
            for source in sources:
                try:
                    with open_photo(source.path) as original:
                        image = ImageOps.exif_transpose(original)
                        width, height = image.size
                        thumbnail = self.thumbnails.ensure(library_id, source, image)
                        # Bound RAM between decoding and model preprocessing; retain aspect ratio.
                        image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
                        prepared.append(
                            PreparedPhoto(source, image.convert("RGB"), width, height, thumbnail)
                        )
                except (OSError, ValueError, Image.DecompressionBombError) as exc:
                    failed.append(source)
                    logger.warning("Skipping unreadable image %s: %s", source.path, exc)
            vectors = (
                self.embeddings.embed_images([item.image for item in prepared])
                if prepared
                else None
            )
            if vectors is not None and (vectors.ndim != 2 or len(vectors) != len(prepared)):
                raise ValueError("Embedding service returned an invalid batch shape")
            with self.database.session() as session:
                job = session.get(IndexingJob, job_id)
                assert job is not None
                job.failed_files += len(failed)
                job.processed_files += len(failed)
                for source in failed:
                    # A corrupt replacement must not retain the old photo's searchable vector.
                    session.execute(
                        delete(Photo).where(
                            Photo.library_id == library_id, Photo.path == str(source.path)
                        )
                    )
                for index, item in enumerate(prepared):
                    try:
                        if PhotoMetadata.from_path(item.source.path) != item.source:
                            raise ValueError("Photo changed during indexing")
                    except (OSError, ValueError) as exc:
                        logger.warning(
                            "Photo changed during indexing: %s: %s", item.source.path, exc
                        )
                        job.failed_files += 1
                        job.processed_files += 1
                        continue
                    photo = session.scalar(
                        select(Photo).where(
                            Photo.library_id == library_id, Photo.path == str(item.source.path)
                        )
                    )
                    if photo is None:
                        photo = Photo(library_id=library_id, path=str(item.source.path))
                        session.add(photo)
                        job.new_files += 1
                    else:
                        job.updated_files += 1
                    photo.filename, photo.extension = item.source.filename, item.source.extension
                    photo.file_size, photo.modified_at = (
                        item.source.file_size,
                        item.source.modified_at,
                    )
                    photo.width, photo.height = item.width, item.height
                    photo.thumbnail_path, photo.indexed_at = str(item.thumbnail), utcnow()
                    session.flush()
                    session.execute(delete(Embedding).where(Embedding.photo_id == photo.id))
                    assert vectors is not None
                    session.add(
                        Embedding(
                            photo_id=photo.id,
                            model_name=self.embeddings.model_name,
                            model_version=self.embeddings.model_version,
                            dimensions=vectors.shape[1],
                            embedding=serialize(vectors[index]),
                        )
                    )
                    job.indexed_files += 1
                    job.processed_files += 1
                logger.info(
                    "Indexing %s: %d/%d, indexed=%d skipped=%d failed=%d",
                    job_id,
                    job.processed_files,
                    job.total_files,
                    job.indexed_files,
                    job.skipped_files,
                    job.failed_files,
                )
        finally:
            for item in prepared:
                item.image.close()
