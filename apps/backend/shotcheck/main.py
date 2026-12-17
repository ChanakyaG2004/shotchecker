import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from shotcheck.api.health import router as health_router
from shotcheck.api.indexing import router as indexing_router
from shotcheck.api.libraries import router as libraries_router
from shotcheck.api.photos import router as photos_router
from shotcheck.api.search import router as search_router
from shotcheck.core.config import Settings
from shotcheck.core.errors import AppError
from shotcheck.core.security import local_access_guard
from shotcheck.db.database import Database
from shotcheck.ml.openclip_model import OpenClipEmbeddingService
from shotcheck.services.embedding_service import EmbeddingService
from shotcheck.services.indexing_service import IndexingService
from shotcheck.services.thumbnail_service import ThumbnailService


def create_app(
    settings: Settings | None = None, embeddings: EmbeddingService | None = None
) -> FastAPI:
    config = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        logging.basicConfig(
            level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s"
        )
        logging.getLogger("httpx").setLevel(logging.WARNING)
        logging.getLogger("httpcore").setLevel(logging.WARNING)
        database = Database(config)
        database.initialize()
        app.state.database = database
        app.state.thumbnails = ThumbnailService(config)
        app.state.embeddings = embeddings or OpenClipEmbeddingService(config)
        app.state.indexing = IndexingService(
            database, app.state.thumbnails, app.state.embeddings, config.batch_size
        )
        logging.getLogger(__name__).info("ShotCheck backend started on loopback")
        try:
            yield
        finally:
            app.state.indexing.close()
            database.close()

    app = FastAPI(title="ShotCheck", version="0.1.1", lifespan=lifespan)
    app.state.settings = config
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.allowed_origins,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type", "Authorization"],
    )
    app.middleware("http")(local_access_guard(config))
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
    )
    app.include_router(health_router)
    app.include_router(libraries_router)
    app.include_router(indexing_router)
    app.include_router(photos_router)
    app.include_router(search_router)

    @app.exception_handler(AppError)
    async def app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse({"detail": exc.message}, status_code=exc.status_code)

    @app.exception_handler(SQLAlchemyError)
    async def database_error(_request: Request, exc: SQLAlchemyError) -> JSONResponse:
        logging.getLogger(__name__).error("Database operation failed", exc_info=exc)
        return JSONResponse({"detail": "Database operation failed. Try again."}, status_code=500)

    return app
