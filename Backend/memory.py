"""
FAISS-backed semantic memory.

Index and metadata are loaded from disk at startup and persisted after each write.

data/memory/
├── index.faiss        # FAISS flat index
└── index_meta.json    # list of { faiss_id, session_id, summary }
"""

import json
from pathlib import Path
from typing import Optional

import faiss
import numpy as np

MEMORY_DIR = Path(__file__).parent / "data" / "memory"
INDEX_PATH = MEMORY_DIR / "index.faiss"
META_PATH = MEMORY_DIR / "index_meta.json"

MEMORY_DIR.mkdir(parents=True, exist_ok=True)

_index: Optional[faiss.IndexFlatL2] = None
_meta: list[dict] = []


def load() -> None:
    """Load the FAISS index and metadata from disk if they exist."""
    global _index, _meta
    if INDEX_PATH.exists():
        _index = faiss.read_index(str(INDEX_PATH))
        _meta = json.loads(META_PATH.read_text()) if META_PATH.exists() else []
    else:
        _index = None
        _meta = []


def save() -> None:
    """Persist the current in-memory index and metadata to disk."""
    faiss.write_index(_index, str(INDEX_PATH))
    META_PATH.write_text(json.dumps(_meta, indent=2))


def upsert(session_id: str, summary: dict, embedding: list[float]) -> None:
    """
    Add a session summary embedding to the index.
    summary must be the full summary dict so retrieved results carry all context.
    Each session is ended once, so this is effectively an add.
    """
    global _index, _meta
    if _index is None:
        load()

    vec = np.array([embedding], dtype="float32")
    faiss.normalize_L2(vec)
    if _index is None:
        _index = faiss.IndexFlatL2(vec.shape[1])
    _index.add(vec)
    _meta.append({
        "faiss_id": _index.ntotal - 1,
        "session_id": session_id,
        "created_at": summary.get("created_at"),
        "themes": summary.get("themes", []),
        "emotional_tone": summary.get("emotional_tone", ""),
        "unresolved": summary.get("unresolved", ""),
        "people": summary.get("people", []),
        "locations": summary.get("locations", []),
        "activities": summary.get("activities", []),
        "raw_summary": summary.get("raw_summary", ""),
    })
    save()


def search(query_embedding: list[float], k: int = 3) -> list[dict]:
    """
    Return the top-k most relevant summary dicts for the given query embedding.
    Each dict contains { faiss_id, session_id, summary }.
    """
    if _index is None:
        load()
    if _index is None or _index.ntotal == 0:
        return []

    vec = np.array([query_embedding], dtype="float32")
    faiss.normalize_L2(vec)
    k = min(k, _index.ntotal)
    _, indices = _index.search(vec, k)
    return [_meta[i] for i in indices[0] if i < len(_meta)]
