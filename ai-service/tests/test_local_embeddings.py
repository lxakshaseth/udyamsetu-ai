from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.exceptions import AppError
from app.factory import create_app
from app.services.local_embeddings import LocalEmbeddings
from tests.contracts.test_internal_contracts import COMMON, SECRET


@pytest.mark.asyncio
async def test_model_reuse_and_normalized_vectors(tmp_path):
    calls = []

    def load(path):
        calls.append(path)
        return SimpleNamespace(
            encode=lambda texts, **kwargs: SimpleNamespace(tolist=lambda: [[1.0, 0.0]] * len(texts))
        )

    service = LocalEmbeddings(tmp_path, 2, load)
    assert await service.encode(["synthetic"]) == [[1.0, 0.0]]
    assert await service.encode(["another"]) == [[1.0, 0.0]]
    assert calls == [tmp_path]


@pytest.mark.asyncio
@pytest.mark.parametrize("vector", [[1.0], [0.0, 0.0], [float("nan"), 0.0]])
async def test_invalid_embeddings_fail_closed(tmp_path, vector):
    model = SimpleNamespace(encode=lambda *args, **kwargs: SimpleNamespace(tolist=lambda: [vector]))
    with pytest.raises(AppError) as error:
        await LocalEmbeddings(tmp_path, 2, lambda _: model).encode(["text"])
    assert error.value.code == "EMBEDDING_UNAVAILABLE"


def test_endpoint_authentication_and_mock_model(tmp_path):
    settings = Settings(
        _env_file=None,
        app_env="test",
        temp_directory=tmp_path,
        internal_api_enabled=True,
        ai_service_secret=SECRET,
        embeddings_local_enabled=True,
        embeddings_model_directory=tmp_path,
        embeddings_model_version="synthetic-v1",
        embeddings_dimensions=2,
    )
    payload = {**COMMON, "texts": ["synthetic"]}
    with TestClient(create_app(settings)) as client:
        model = SimpleNamespace(
            encode=lambda *args, **kwargs: SimpleNamespace(tolist=lambda: [[1.0, 0.0]])
        )
        client.app.state.local_embeddings.loader = lambda _: model
        assert client.post("/internal/embeddings", json=payload).status_code == 401
        result = client.post(
            "/internal/embeddings", json=payload, headers={"Authorization": f"Bearer {SECRET}"}
        )
        assert result.status_code == 200
        assert result.json()["modelVersion"] == "synthetic-v1"
        assert result.json()["vectors"] == [[1.0, 0.0]]
