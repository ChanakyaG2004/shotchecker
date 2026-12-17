import logging
from time import perf_counter

import numpy as np
from sqlalchemy import select

from shotcheck.core.errors import AppError
from shotcheck.db.database import Database
from shotcheck.db.models import Embedding, Library, Photo
from shotcheck.schemas.search import SearchRequest, SearchResponse, SearchResult
from shotcheck.services.embedding_codec import deserialize, normalize
from shotcheck.services.embedding_service import EmbeddingService, Vector
from shotcheck.services.photo_service import photo_response

logger = logging.getLogger(__name__)


def rank_vectors(matrix: Vector, query: Vector, limit: int) -> tuple[list[int], list[float]]:
    if matrix.ndim != 2 or query.ndim != 1 or matrix.shape[1] != query.size:
        raise ValueError("Image and text embedding dimensions do not match")
    scores = matrix @ normalize(query)
    # Stable ties preserve the deterministic photo ordering from the database.
    order = np.argsort(-scores, kind="stable")[:limit]
    return order.tolist(), scores[order].astype(float).tolist()


class SearchService:
    def __init__(self, database: Database, embeddings: EmbeddingService):
        self.database, self.embeddings = database, embeddings

    def search(self, library_id: str, request: SearchRequest) -> SearchResponse:
        started = perf_counter()
        logger.info("Search library=%s query=%r", library_id, request.query)
        with self.database.session() as session:
            if session.get(Library, library_id) is None:
                raise AppError("Library not found.", 404)
            if request.mode == "filename":
                # Filename lookup does not load the AI model or require embeddings.
                photos = list(session.scalars(select(Photo).where(Photo.library_id == library_id)))
                query = request.query.casefold()
                matches = [photo for photo in photos if query in photo.filename.casefold()]
                matches.sort(
                    key=lambda photo: (
                        photo.filename.casefold() != query,
                        not photo.filename.casefold().startswith(query),
                        len(photo.filename),
                        photo.filename.casefold(),
                        photo.id,
                    )
                )
                return SearchResponse(
                    query=request.query,
                    mode="filename",
                    results=[
                        SearchResult(**photo_response(photo).model_dump())
                        for photo in matches[: request.limit]
                    ],
                    searched_photos=len(photos),
                    total_matches=len(matches),
                    duration_ms=(perf_counter() - started) * 1000,
                )
            rows = session.execute(
                select(Photo, Embedding)
                .join(Embedding, Embedding.photo_id == Photo.id)
                .where(
                    Photo.library_id == library_id,
                    Embedding.model_name == self.embeddings.model_name,
                    Embedding.model_version == self.embeddings.model_version,
                )
                .order_by(Photo.id)
            ).all()
        results: list[SearchResult] = []
        if rows:
            query_vector = self.embeddings.embed_text(request.query)
            try:
                matrix = np.stack(
                    [
                        deserialize(embedding.embedding, embedding.dimensions)
                        for _, embedding in rows
                    ]
                )
                indices, scores = rank_vectors(matrix, query_vector, request.limit)
            except ValueError as exc:
                logger.exception("Stored embeddings need repair")
                raise AppError(
                    "Stored embeddings are incompatible or damaged. Reindex this library.", 409
                ) from exc
            results = [
                SearchResult(**photo_response(rows[index][0]).model_dump(), score=score)
                for index, score in zip(indices, scores, strict=True)
            ]
        duration = (perf_counter() - started) * 1000
        logger.info("Search completed: %d photos in %.2fms", len(rows), duration)
        return SearchResponse(
            query=request.query, results=results, searched_photos=len(rows), duration_ms=duration
        )
