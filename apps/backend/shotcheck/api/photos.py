from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel

from shotcheck.schemas.photo import PhotoPage, PhotoResponse
from shotcheck.services.photo_service import PhotoService

router = APIRouter(prefix="/api", tags=["photos"])


def photos(request: Request) -> PhotoService:
    return PhotoService(request.app.state.database, request.app.state.thumbnails)


Service = Annotated[PhotoService, Depends(photos)]


class OriginalLocation(BaseModel):
    path: str


@router.get("/photos/{photo_id}/original-location", response_model=OriginalLocation)
def original_location(photo_id: str, service: Service) -> OriginalLocation:
    return OriginalLocation(path=str(service.original_path(photo_id)))


@router.get("/libraries/{library_id}/photos", response_model=PhotoPage)
def list_photos(
    library_id: str,
    service: Service,
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
) -> PhotoPage:
    return service.list(library_id, offset, limit)


@router.get("/photos/{photo_id}", response_model=PhotoResponse)
def get_photo(photo_id: str, service: Service) -> PhotoResponse:
    return service.get(photo_id)


@router.get("/photos/{photo_id}/thumbnail")
def thumbnail(photo_id: str, service: Service) -> FileResponse:
    return FileResponse(service.image_path(photo_id), media_type="image/jpeg")


@router.get("/photos/{photo_id}/preview")
def preview(photo_id: str, service: Service) -> FileResponse:
    return FileResponse(service.image_path(photo_id, preview=True), media_type="image/jpeg")
