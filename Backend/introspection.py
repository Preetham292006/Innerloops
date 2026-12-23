"""
Weekly introspection pipeline.
Reads recent session summaries, original conversation context, and persistent people memory,
then synthesises a holistic self-portrait of the user, saved as data/introspection.json.
"""

import json
import re
from datetime import datetime

import llm
import people
import storage

INTROSPECTION_SYSTEM_PROMPT = """
You are an empathetic analyst building a deep, private self-portrait of a user from their journaling history.

You are given recent session summaries and known personal entities (people in the user's orbit). Synthesise them into a holistic introspection.

Return a JSON object with exactly these fields:
- interests_hobbies: list[str] — topics, hobbies, and activities that recur across sessions
- achievements: list[str] — things the user has accomplished, overcome, or is proud of
- current_focus: str — what the user seems most preoccupied with across recent sessions
- current_feeling: str — the dominant emotional tone across the most recent sessions
- mental_health_profile: str — longitudinal patterns: recurring struggles, coping strategies, resilience signals, and how they evolve over time. Be specific and compassionate.
- people: list[dict] — people who appear in the user's orbit. Each entry MUST be an object:
  {"name": str, "relationship": str, "context": str}
  Preserve explicitly mentioned names and their relationships. If no relationship was specified, keep relationship empty.
- emotional_themes: list[str] — recurring emotional patterns or correlations observed (e.g. "exercise → better mood", "Sunday evenings → anxiety spikes")

Rules:
- Draw insights from patterns across all sessions, not just the most recent one.
- For lists: deduplicate and order by relevance/recurrence.
- Be specific — use names, events, and details from the provided records.
- Return only valid JSON, no markdown.
""".strip()

REQUIRED_LIST_FIELDS = ["interests_hobbies", "achievements", "people", "emotional_themes"]
REQUIRED_STR_FIELDS = ["current_focus", "current_feeling", "mental_health_profile"]


def _clean_and_parse_json(raw: str) -> dict:
    """
    Robustly extract and validate the JSON object returned by the LLM.
    Handles markdown fences, extraneous prose, and enforces field structure.
    Merges with persistent people memory so no known contact is ever lost.
    """
    cleaned = raw.strip()

    # Strip markdown code blocks if present
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
    if match:
        cleaned = match.group(1).strip()

    # Extract outermost JSON boundaries
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]

    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError(f"Expected a JSON object from LLM, got {type(data).__name__}")

    # Validate and normalize list fields
    for field in REQUIRED_LIST_FIELDS:
        val = data.get(field, [])
        if not isinstance(val, list):
            val = [val] if val else []

        if field == "people":
            normalized_people = []
            for item in val:
                if isinstance(item, dict):
                    n = str(item.get("name", "")).strip()
                    r = str(item.get("relationship", "") or item.get("role", "")).strip()
                    c = str(item.get("context", "") or item.get("description", "")).strip()
                    m = int(item.get("mentions", 1) or 1)
                    if n and n.lower() not in people.NON_PEOPLE:
                        normalized_people.append({"name": n, "relationship": r, "context": c, "mentions": m})
                elif isinstance(item, str) and item.strip():
                    parts = item.split("-", 1)
                    n = parts[0].strip()
                    ctx = parts[1].strip() if len(parts) > 1 else ""
                    if n and n.lower() not in people.NON_PEOPLE:
                        normalized_people.append({"name": n, "relationship": "", "context": ctx, "mentions": 1})

            # Merge with persistent people memory to guarantee zero data loss
            persistent_people = storage.get_people()
            by_name = {p["name"].lower(): p for p in normalized_people}
            for kp in persistent_people:
                k = kp["name"].lower()
                if k not in by_name:
                    normalized_people.append(dict(kp))
                else:
                    # Enrich with persistent mention count and relationship if missing
                    existing = by_name[k]
                    existing["mentions"] = max(existing.get("mentions", 1), kp.get("mentions", 1))
                    if not existing.get("relationship") and kp.get("relationship"):
                        existing["relationship"] = kp["relationship"]
                    if not existing.get("context") and kp.get("context"):
                        existing["context"] = kp["context"]

            data["people"] = normalized_people
        else:
            data[field] = [str(x).strip() for x in val if x]

    # Validate and normalize string fields
    for field in REQUIRED_STR_FIELDS:
        val = data.get(field, "")
        data[field] = str(val).strip() if val is not None else ""

    return data


def run() -> dict:
    """
    Synchronises people memory, loads recent summaries, calls the LLM,
    saves and returns the fresh introspection snapshot.
    """
    # 1. Backfill any historical or recent session messages first
    people.backfill_all_sessions()

    summaries = storage.list_summaries(limit=10)
    sessions = storage.list_sessions()
    if not summaries and not sessions:
        raise ValueError("No session history available to generate introspection. Have a conversation with Ollie first!")

    introspection = _build_introspection(summaries)
    introspection["generated_at"] = datetime.now().isoformat()
    introspection["based_on_sessions"] = max(len(summaries), len(sessions))

    # Persist only after complete, successful synthesis and validation
    storage.save_introspection(introspection)
    return introspection


def _build_introspection(summaries: list[dict]) -> dict:
    """Compose the summary block, recent dialogues, and known people memory, then call LLM."""
    blocks = []
    summarized_session_ids = set()

    for i, s in enumerate(summaries, 1):
        s_id = s.get("session_id")
        if s_id:
            summarized_session_ids.add(s_id)
        parts = [f"Session {i} ({s.get('created_at', 'unknown date')})"]
        if s.get("raw_summary"):
            parts.append(f"Summary: {s['raw_summary']}")
        if s.get("themes"):
            parts.append(f"Themes: {', '.join(s['themes'])}")
        if s.get("emotional_tone"):
            parts.append(f"Emotional tone: {s['emotional_tone']}")
        if s.get("unresolved"):
            parts.append(f"Unresolved: {s['unresolved']}")
        if s.get("people"):
            parts.append(f"People: {', '.join(s['people'])}")
        if s.get("locations"):
            parts.append(f"Locations: {', '.join(s['locations'])}")
        if s.get("activities"):
            parts.append(f"Activities: {', '.join(s['activities'])}")
        blocks.append("\n".join(parts))

    # Also include any recent sessions that haven't been summarized yet
    all_sessions = storage.list_sessions()
    unsummarized = [s for s in all_sessions if s["id"] not in summarized_session_ids]
    for s_info in unsummarized[:3]:
        try:
            full_s = storage.get_session(s_info["id"])
            user_msgs = [m["content"] for m in full_s.get("messages", []) if m.get("role") == "user"]
            if user_msgs:
                blocks.append(
                    f"Recent Dialogue ({full_s.get('created_at', 'recent')}):\n"
                    + "\n".join(f"USER: {msg}" for msg in user_msgs)
                )
        except Exception:
            pass

    # Provide persistent known people memory
    known_people = storage.get_people()
    people_lines = []
    for p in known_people:
        rel = f" ({p['relationship']})" if p.get("relationship") else ""
        ctx = f" — {p['context']}" if p.get("context") else ""
        people_lines.append(f"- {p['name']}{rel}{ctx}")

    prompt_parts = []
    if people_lines:
        prompt_parts.append("KNOWN PEOPLE IN USER'S ORBIT:\n" + "\n".join(people_lines))
    if blocks:
        prompt_parts.append("RECENT SESSION SUMMARIES & CONVERSATIONS:\n\n" + "\n\n---\n\n".join(blocks))

    prompt = "\n\n".join(prompt_parts)
    raw = llm.chat([{"role": "user", "content": prompt}], system=INTROSPECTION_SYSTEM_PROMPT)
    return _clean_and_parse_json(raw)
