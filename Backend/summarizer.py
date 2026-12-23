"""
Post-session summarization pipeline.
Called as a FastAPI BackgroundTask after a session ends.

Extracts themes, unresolved threads, emotional tone, and a raw summary,
then embeds and upserts the result into FAISS for semantic recall.
"""

import json
import re

import llm
import memory
import people
import storage

SUMMARY_SYSTEM_PROMPT = """
You are a thoughtful assistant that distills a journaling conversation into structured insight.
Given the conversation below, return a JSON object with these fields:
- themes: list of 1-3 short topic tags (e.g. ["procrastination", "work anxiety"])
- unresolved: one sentence describing any open thread or unresolved feeling (empty string if none)
- emotional_tone: one short phrase describing the user's overall emotional state
- people: list of real people in the user's life mentioned, with brief context (e.g. ["Mia - sister", "Dr. Patel - therapist"]); empty list if none. Do not include the AI companion.
- locations: list of specific places mentioned (e.g. ["Brisbane", "the gym", "uni library"]); empty list if none
- activities: list of activities or events discussed (e.g. ["job interview", "hiking trip", "exam revision"]); empty list if none
- raw_summary: 3-4 sentence plain-English summary of what was discussed. Naturally weave in the key people, locations, and activities so the summary reads as a self-contained record a future reader could search against. Be specific — names, places, and events matter more than vague descriptions.

Return only valid JSON, no markdown.
""".strip()


def _clean_and_parse_json(raw: str) -> dict:
    """Robustly parse JSON returned by LLM, stripping markdown fences."""
    cleaned = raw.strip()
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
    if match:
        cleaned = match.group(1).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


def run(session_id: str) -> None:
    """
    Summarise the session, store the summary, embed it, and upsert into FAISS.
    Also extracts and persists personal entities (people in user's orbit).
    Called as a background task after a session ends.
    """
    session = storage.get_session(session_id)
    messages = session.get("messages", [])
    if not messages:
        return

    # Extract people explicitly mentioned in this session and update people memory
    people.extract_and_update(session_id, messages)

    summary = _build_summary(messages)
    summary["session_id"] = session_id
    summary["created_at"] = session.get("created_at")

    # If the LLM summary also noticed people, merge them
    if summary.get("people"):
        summary["people"] = _normalise_people(summary["people"])
        llm_people = []
        for p in summary["people"]:
            if isinstance(p, str) and "-" in p:
                parts = p.split("-", 1)
                llm_people.append({"name": parts[0].strip(), "context": parts[1].strip()})
        if llm_people:
            storage.merge_people(llm_people, session_id=session_id)

    # Ensure all people in people memory for this session are in summary["people"]
    known_for_session = [p for p in storage.get_people() if p.get("last_mentioned") == session_id or p.get("first_mentioned") == session_id]
    existing_p_names = {p.split(" - ")[0].lower() for p in summary.get("people", [])}
    for kp in known_for_session:
        if kp["name"].lower() not in existing_p_names:
            summary.setdefault("people", []).append(f"{kp['name']} - {kp.get('relationship', '')}: {kp.get('context', '')}".strip(" -:"))

    storage.save_summary(session_id, summary)

    embed_text = _build_embed_text(summary)
    embedding = llm.embed(embed_text)
    memory.upsert(session_id, summary, embedding)


def _normalise_people(people: list) -> list[str]:
    """Ensure people entries are strings regardless of what the LLM returned."""
    result = []
    for p in people:
        if isinstance(p, dict):
            name = p.get("name", "")
            context = p.get("context", "") or p.get("role", "") or p.get("description", "")
            result.append(f"{name} - {context}".strip(" -") if context else name)
        else:
            result.append(str(p))
    return result


def _build_embed_text(summary: dict) -> str:
    """Compose a rich text for embedding that includes entities alongside the summary."""
    parts = [summary["raw_summary"]]
    if summary.get("people"):
        parts.append("People: " + ", ".join(_normalise_people(summary["people"])))
    if summary.get("locations"):
        parts.append("Locations: " + ", ".join(summary["locations"]))
    if summary.get("activities"):
        parts.append("Activities: " + ", ".join(summary["activities"]))
    if summary.get("themes"):
        parts.append("Themes: " + ", ".join(summary["themes"]))
    return " | ".join(parts)


def _build_summary(messages: list[dict]) -> dict:
    """Call the LLM and parse the returned JSON summary."""
    conversation = "\n".join(f"{m['role'].upper()}: {m['content']}" for m in messages)
    raw = llm.chat([{"role": "user", "content": conversation}], system=SUMMARY_SYSTEM_PROMPT)
    return _clean_and_parse_json(raw)
