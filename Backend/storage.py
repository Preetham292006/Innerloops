"""
JSON file storage for sessions, summaries, and the user profile.

data/
├── sessions/
│   └── {session_id}.json           # chat messages for a session
├── summaries/
│   └── {session_id}_summary.json   # post-session summary
└── profile.json                    # running user understanding
"""

import json
import re
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional

DATA_DIR = Path(__file__).parent / "data"
SESSIONS_DIR = DATA_DIR / "sessions"
SUMMARIES_DIR = DATA_DIR / "summaries"
PROFILE_PATH = DATA_DIR / "profile.json"
INTROSPECTION_PATH = DATA_DIR / "introspection.json"
STARTERS_PATH = DATA_DIR / "starters.json"
PEOPLE_PATH = DATA_DIR / "people.json"

SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
SUMMARIES_DIR.mkdir(parents=True, exist_ok=True)

_EMPTY_PROFILE = {
    "name": "",
    "age": None,
    "location": "",
    "occupation": "",
    "timezone": "",
}

_EMPTY_INTROSPECTION: dict = {
    "interests_hobbies": [],
    "achievements": [],
    "current_focus": "",
    "current_feeling": "",
    "mental_health_profile": "",
    "people": [],
    "emotional_themes": [],
}


# ── Sessions ──────────────────────────────────────────────────────────────────

def create_session() -> dict:
    session = {
        "id": str(uuid.uuid4()),
        "created_at": datetime.now().isoformat(),
        "messages": [],
    }
    _write_session(session["id"], session)
    return session


def get_session(session_id: str) -> dict:
    return json.loads((SESSIONS_DIR / f"{session_id}.json").read_text())


def list_sessions() -> list[dict]:
    sessions = [json.loads(p.read_text()) for p in SESSIONS_DIR.glob("*.json")]
    sessions.sort(key=lambda s: s.get("created_at", ""), reverse=True)
    return [
        {
            "id": s["id"],
            "created_at": s.get("created_at"),
            "message_count": len(s["messages"]),
        }
        for s in sessions
    ]


def append_message(session_id: str, role: str, content: str, image_b64: Optional[str] = None) -> None:
    session = get_session(session_id)
    msg: dict = {"role": role, "content": content}
    if image_b64:
        msg["image_b64"] = image_b64
    session["messages"].append(msg)
    _write_session(session_id, session)


# ── Summaries ─────────────────────────────────────────────────────────────────

def save_summary(session_id: str, summary: dict) -> None:
    (SUMMARIES_DIR / f"{session_id}_summary.json").write_text(json.dumps(summary, indent=2))


def get_summary(session_id: str) -> Optional[dict]:
    path = SUMMARIES_DIR / f"{session_id}_summary.json"
    return json.loads(path.read_text()) if path.exists() else None


def list_summaries(limit: int = 10) -> list[dict]:
    paths = sorted(
        SUMMARIES_DIR.glob("*_summary.json"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    return [json.loads(p.read_text()) for p in paths[:limit]]


# ── Profile ───────────────────────────────────────────────────────────────────

def get_profile() -> dict:
    if not PROFILE_PATH.exists():
        return dict(_EMPTY_PROFILE)
    return json.loads(PROFILE_PATH.read_text())


def save_profile(profile: dict) -> None:
    PROFILE_PATH.write_text(json.dumps(profile, indent=2))


# ── Introspection ─────────────────────────────────────────────────────────────

def get_introspection() -> dict:
    if not INTROSPECTION_PATH.exists():
        data = dict(_EMPTY_INTROSPECTION)
    else:
        try:
            data = json.loads(INTROSPECTION_PATH.read_text(encoding="utf-8"))
        except Exception:
            data = dict(_EMPTY_INTROSPECTION)

    # Merge with persistent people memory so known people are never missing
    people_memory = get_people()
    if people_memory:
        raw_people = list(data.get("people", []))
        existing_names = set()
        for p in raw_people:
            if isinstance(p, dict):
                existing_names.add(p.get("name", "").strip().lower())
            elif isinstance(p, str):
                existing_names.add(p.split("-")[0].strip().lower())

        for pm in people_memory:
            if pm.get("name", "").strip().lower() not in existing_names:
                raw_people.append(pm)
        data["people"] = raw_people

    return data


def save_introspection(introspection: dict) -> None:
    INTROSPECTION_PATH.write_text(json.dumps(introspection, indent=2), encoding="utf-8")


# ── People Memory ─────────────────────────────────────────────────────────────

def get_people() -> list[dict]:
    """Return the list of known people from persistent storage."""
    if not PEOPLE_PATH.exists():
        return []
    try:
        data = json.loads(PEOPLE_PATH.read_text(encoding="utf-8"))
        if isinstance(data, list):
            return data
        if isinstance(data, dict):
            return data.get("people", [])
        return []
    except Exception:
        return []


def save_people(people: list[dict]) -> None:
    """Persist the list of people to disk."""
    PEOPLE_PATH.write_text(json.dumps(people, indent=2, ensure_ascii=False), encoding="utf-8")


def synthesize_context(existing_ctx: str, new_ctx: str) -> str:
    """Combine and clean contextual descriptions without ugly repetitive run-on strings."""
    if not existing_ctx:
        return new_ctx.strip()
    if not new_ctx:
        return existing_ctx.strip()

    sentences: list[str] = []
    for text in (existing_ctx, new_ctx):
        for s in re.split(r"[.!?]\s*", text):
            s = s.strip()
            if s and len(s) > 3:
                norm = s.lower()
                if not any(norm in seen.lower() or seen.lower() in norm for seen in sentences):
                    sentences.append(s)

    return ". ".join(sentences[:3]) + "."


def merge_people(new_people: list[dict], session_id: Optional[str] = None) -> list[dict]:
    """
    Merge newly extracted people into persistent memory.
    - Matches case-insensitively.
    - Preserves proper capitalization.
    - Upgrades relationship when specific.
    - Enriches context with new facts.
    - Increments mentions on distinct session or appearance.
    - Never deletes existing people with an empty extraction.
    """
    if not new_people:
        return get_people()

    existing = get_people()
    by_name: dict[str, dict] = {}
    for p in existing:
        k = p.get("name", "").strip().lower()
        # Filter out any accidental non-person leftovers
        if k and k not in {"ollie", "ai", "assistant", "user", "me", "my", "myself", "someone"}:
            by_name[k] = dict(p)

    for p in new_people:
        raw_name = p.get("name", "").strip()
        k = raw_name.lower()
        if not k or k in {"ollie", "ai", "assistant", "user", "me", "my", "myself", "someone"}:
            continue

        rel = p.get("relationship", "").strip()
        ctx = p.get("context", "").strip()
        s_id = session_id or p.get("last_mentioned", "") or p.get("session_id", "")

        if k in by_name:
            curr = by_name[k]
            # Keep best capitalized name
            if raw_name != curr.get("name") and raw_name[0].isupper() and not curr.get("name", "")[0].isupper():
                curr["name"] = raw_name
            elif raw_name.istitle() and not curr.get("name", "").istitle():
                curr["name"] = raw_name

            # Upgrade relationship if previously blank or generic
            if rel and not curr.get("relationship"):
                curr["relationship"] = rel
            elif rel and curr.get("relationship", "").lower() in {"acquaintance", "known", ""}:
                curr["relationship"] = rel

            # Enrich context cleanly
            if ctx:
                curr["context"] = synthesize_context(curr.get("context", ""), ctx)

            # Mentions and session update
            if s_id and s_id != curr.get("last_mentioned"):
                curr["mentions"] = curr.get("mentions", 1) + 1
                curr["last_mentioned"] = s_id
            else:
                curr["mentions"] = max(curr.get("mentions", 1), p.get("mentions", 1))
        else:
            # Capitalize first letter if lowercase
            proper_name = raw_name.title() if raw_name.islower() else raw_name
            by_name[k] = {
                "name": proper_name,
                "relationship": rel,
                "context": ctx,
                "first_mentioned": s_id,
                "last_mentioned": s_id,
                "mentions": max(1, p.get("mentions", 1)),
            }

    merged = list(by_name.values())
    merged.sort(key=lambda x: x.get("name", "").lower())
    save_people(merged)
    return merged


# ── Starters ──────────────────────────────────────────────────────────────────

def get_starters() -> list[dict]:
    if not STARTERS_PATH.exists():
        return []
    return json.loads(STARTERS_PATH.read_text())


def save_starters(starters: list[str]) -> None:
    data = [{"id": str(uuid.uuid4()), "text": s, "category": "generated"} for s in starters]
    STARTERS_PATH.write_text(json.dumps(data, indent=2))


# ── Internal ──────────────────────────────────────────────────────────────────

def _write_session(session_id: str, session: dict) -> None:
    (SESSIONS_DIR / f"{session_id}.json").write_text(json.dumps(session, indent=2))
