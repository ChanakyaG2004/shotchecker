from pathlib import Path

from conftest import FakeEmbeddings
from fastapi.testclient import TestClient
from sqlalchemy import inspect

from shotcheck.core.config import Settings
from shotcheck.main import create_app


def test_health_initializes_persistent_database(tmp_path: Path) -> None:
    settings = Settings(data_dir=tmp_path)
    with TestClient(create_app(settings, FakeEmbeddings())) as client:
        assert client.get("/api/health").json()["status"] == "ok"
        assert settings.database_path.exists()
        assert "libraries" in inspect(client.app.state.database.engine).get_table_names()
