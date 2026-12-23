import json

from fastapi import APIRouter, HTTPException

import llm
import storage

router = APIRouter()

STARTERS_SYSTEM_PROMPT = """
You are Ollie, a warm otter companion in the innerlooop journaling app.

Given the user's profile and their introspection (a synthesised self-portrait built from recent journaling sessions), generate exactly 3 personalised conversation starters. These are shown as tappable suggestions when the user opens a new session — they remove the blank-page problem.

Good starters:
- Reference something specific from the user's life (not generic)
- Are warm, curious, and forward-looking
- Feel like something a caring friend would actually say
- Are short enough to read at a glance (1-2 sentences max)

Return a JSON object with one field:
- starters: list of exactly 3 strings

Return only valid JSON, no markdown.
""".strip()


def _build_generate_prompt(profile: dict, introspection: dict) -> str:
    parts = ["USER PROFILE:"]
    for k, v in profile.items():
        if v:
            parts.append(f"  {k}: {v}")

    parts.append("\nINTROSPECTION:")
    if introspection.get("current_focus"):
        parts.append(f"  Current focus: {introspection['current_focus']}")
    if introspection.get("current_feeling"):
        parts.append(f"  Current feeling: {introspection['current_feeling']}")
    if introspection.get("interests_hobbies"):
        parts.append(f"  Interests/hobbies: {', '.join(introspection['interests_hobbies'])}")
    if introspection.get("emotional_themes"):
        parts.append(f"  Emotional themes: {', '.join(introspection['emotional_themes'])}")
    if introspection.get("achievements"):
        parts.append(f"  Achievements: {', '.join(introspection['achievements'])}")
    if introspection.get("people"):
        people_labels = []
        for p in introspection["people"]:
            if isinstance(p, dict):
                name = p.get("name", "").strip()
                rel = p.get("relationship", "").strip()
                if name:
                    people_labels.append(f"{name} ({rel})" if rel else name)
            elif p:
                people_labels.append(str(p).strip())
        if people_labels:
            parts.append(f"  People in their life: {', '.join(people_labels)}")
    if introspection.get("mental_health_profile"):
        parts.append(f"  Mental health profile: {introspection['mental_health_profile']}")

    return "\n".join(parts)


# GET /starters
@router.get("/")
def get_starters():
    """Return cached conversation starters."""
    return {"starters": [s["text"] for s in storage.get_starters()]}


# POST /starters/generate
@router.post("/generate")
def generate_starters():
    """
    Generate 3 personalised conversation starters using the LLM,
    drawing from the user's profile and latest introspection.
    Saves the result to starters.json and returns it.
    """
    profile = storage.get_profile()
    introspection = storage.get_introspection()

    if not any(introspection.get(k) for k in ("current_focus", "interests_hobbies", "emotional_themes")):
        raise HTTPException(
            status_code=422,
            detail="No introspection data available. Run the introspection pipeline first.",
        )

    prompt = _build_generate_prompt(profile, introspection)
    raw = llm.chat([{"role": "user", "content": prompt}], system=STARTERS_SYSTEM_PROMPT)

    try:
        data = json.loads(raw)
        starters = data["starters"]
    except (json.JSONDecodeError, KeyError) as e:
        raise HTTPException(status_code=500, detail=f"LLM returned invalid response: {e}")

    storage.save_starters(starters)
    return {"starters": starters}
