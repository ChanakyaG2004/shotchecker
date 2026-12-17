import logging
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import select

from shotcheck.db.database import Database
from shotcheck.db.models import Embedding, Photo
from shotcheck.services.embedding_codec import deserialize
from shotcheck.services.embedding_service import EmbeddingService
from shotcheck.services.scanner import PhotoMetadata


@dataclass
class IndexingPlan:
    pending: list[PhotoMetadata]
    unchanged: list[PhotoMetadata]
    deleted_ids: list[str]


def plan_indexing(
    database: Database, library_id: str, files: list[PhotoMetadata], embeddings: EmbeddingService
) -> IndexingPlan:
    with database.session() as session:
        photos = {
            photo.path: photo
            for photo in session.scalars(select(Photo).where(Photo.library_id == library_id))
        }
        valid_embeddings: set[str] = set()
        for embedding in session.scalars(
            select(Embedding)
            .join(Photo)
            .where(
                Photo.library_id == library_id,
                Embedding.model_name == embeddings.model_name,
                Embedding.model_version == embeddings.model_version,
            )
        ):
            try:
                deserialize(embedding.embedding, embedding.dimensions)
                valid_embeddings.add(embedding.photo_id)
            except ValueError:
                logging.getLogger(__name__).warning(
                    "Scheduling damaged embedding for repair: %s", embedding.photo_id
                )
    pending, unchanged = [], []
    seen = set()
    for source in files:
        path = str(source.path)
        seen.add(path)
        photo = photos.get(path)
        if (
            photo
            and photo.file_size == source.file_size
            and photo.modified_at == source.modified_at
            and photo.id in valid_embeddings
        ):
            unchanged.append(source)
        else:
            pending.append(source)
    # A file recreated during this scan is left for the next scan rather than removed.
    deleted = [
        photo.id for path, photo in photos.items() if path not in seen and not Path(path).exists()
    ]
    return IndexingPlan(pending, unchanged, deleted)
