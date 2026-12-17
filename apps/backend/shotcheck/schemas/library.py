from datetime import UTC, datetime

from pydantic import BaseModel, ConfigDict, Field, field_serializer


class LibraryCreate(BaseModel):
    folder_path: str = Field(min_length=1, max_length=4096)
    name: str | None = Field(default=None, min_length=1, max_length=200)


class LibraryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    folder_path: str
    created_at: datetime
    updated_at: datetime
    last_indexed_at: datetime | None
    photo_count: int = 0
    index_status: str | None = None
    active_job_id: str | None = None
    latest_job_id: str | None = None

    @field_serializer("created_at", "updated_at", "last_indexed_at")
    def serialize_date(self, value: datetime | None) -> str | None:
        return value.replace(tzinfo=UTC).isoformat() if value else None
