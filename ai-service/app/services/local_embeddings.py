"""Optional local embeddings. The model directory must be provisioned by the operator."""

import asyncio
import importlib
import math
from collections.abc import Callable
from pathlib import Path
from typing import Any

from app.core.exceptions import AppError


def load_model(path: Path) -> Any:
    module = importlib.import_module("sentence_transformers")
    return module.SentenceTransformer(str(path), local_files_only=True, trust_remote_code=False)


class LocalEmbeddings:
    def __init__(self, path: Path, dimensions: int, loader: Callable[[Path], Any] = load_model):
        self.path = path
        self.dimensions = dimensions
        self.loader = loader
        self.model: Any = None
        self.lock = asyncio.Lock()

    def _encode(self, texts: list[str]) -> list[list[float]]:
        if self.model is None:
            self.model = self.loader(self.path)
        result = self.model.encode(texts, normalize_embeddings=True, convert_to_numpy=True)
        vectors = result.tolist()
        if not isinstance(vectors, list) or len(vectors) != len(texts):
            raise ValueError("Invalid vector count")
        output: list[list[float]] = []
        for vector in vectors:
            if not isinstance(vector, list) or len(vector) != self.dimensions:
                raise ValueError("Invalid vector dimension")
            if any(type(value) not in (int, float) or not math.isfinite(value) for value in vector):
                raise ValueError("Invalid vector value")
            norm = math.sqrt(sum(value * value for value in vector))
            if not math.isclose(norm, 1.0, rel_tol=1e-4, abs_tol=1e-4):
                raise ValueError("Invalid vector norm")
            output.append([float(value) for value in vector])
        return output

    async def encode(self, texts: list[str]) -> list[list[float]]:
        async with self.lock:
            task = asyncio.create_task(asyncio.to_thread(self._encode, texts))
            try:
                return await asyncio.shield(task)
            except asyncio.CancelledError:
                # Keep the lock until the inference thread exits, even on cancellation.
                try:
                    await asyncio.shield(task)
                except Exception:
                    pass
                raise
            except Exception:
                raise AppError(
                    503, "EMBEDDING_UNAVAILABLE", "Local embeddings unavailable."
                ) from None
