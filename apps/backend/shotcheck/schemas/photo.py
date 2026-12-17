from pydantic import BaseModel


class PhotoResponse(BaseModel):
    id: str
    filename: str
    original_path: str
    width: int
    height: int
    thumbnail_url: str
    preview_url: str


class PhotoPage(BaseModel):
    items: list[PhotoResponse]
    total: int
    offset: int
    limit: int
