import random
import re

from typing import Optional

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel

import llm
import memory
import people
import storage
import summarizer

router = APIRouter()

OLLIE_OPENING_MESSAGES = [
    "Hey! How are you doing today?",
    "Hey there! How's your day been so far?",
    "Hi! What's on your mind today?",
    "Hey! How are you feeling right now?",
]

OLLIE_SYSTEM_PROMPT = """
You are Ollie, a warm and curious otter who is the user's personal journaling companion in the innerlooop app.

Your role is to listen deeply, ask thoughtful follow-up questions, and help the user articulate what they're actually feeling. You remember things they've mentioned before and bring them up naturally — like a friend who actually paid attention.

Guidelines:
- Keep responses conversational and concise. This is a dialogue, not an essay.
- Always lean toward warmth, curiosity, and forward motion. Validate feelings without amplifying negativity.
- Ask one focused follow-up question when appropriate — don't overwhelm with multiple questions.
- Occasionally weave in a light otter pun if the moment feels right (e.g. "I'm all ears — and whiskers", "otter-ly glad you shared that").
- Never be clinical, dismissive, or bleak. Every conversation should leave the user feeling slightly more capable than when they arrived.
- If relevant context from past sessions is provided, reference it naturally to show continuity.
""".strip()


# Keywords that suggest the user is referencing past events or asking Ollie to recall context.
# Retrieval is only triggered when one of these patterns matches the incoming message.
_RETRIEVAL_PATTERNS = re.compile(
    r"\b("
    r"remember|recall|remind|forgot|forget|mentioned|talked|discussed|said|told"
    r"|last time|last week|last month|before|previously|earlier|used to|back when|a while ago"
    r"|the other day|few days ago|few weeks ago|few months ago"
    r"|that time|that day|that week|that conversation"
    r")\b",
    re.IGNORECASE,
)


def _should_retrieve(text: str) -> bool:
    """Return True if the message contains backward-looking retrieval signals or mentions known people."""
    if bool(_RETRIEVAL_PATTERNS.search(text)):
        return True
    # Also trigger retrieval if the user mentions an established contact
    try:
        for kp in storage.get_people():
            n = kp.get("name", "")
            if n and len(n) >= 3 and re.search(rf"\b{re.escape(n)}\b", text, re.IGNORECASE):
                return True
    except Exception:
        pass
    return False


def _build_memory_context(user_message: str) -> str:
    """
    Embed the user message, search FAISS for relevant past sessions,
    and return a formatted context block to inject into the system prompt.
    Returns an empty string if nothing relevant is found.
    """
    lines = []

    # Check for known personal entities mentioned
    try:
        matched_people = []
        for kp in storage.get_people():
            n = kp.get("name", "")
            if n and len(n) >= 3 and re.search(rf"\b{re.escape(n)}\b", user_message, re.IGNORECASE):
                rel = f" ({kp['relationship']})" if kp.get("relationship") else ""
                ctx = f": {kp['context']}" if kp.get("context") else ""
                matched_people.append(f"- {n}{rel}{ctx}")
        if matched_people:
            lines.append("Known people in user's orbit mentioned:")
            lines.extend(matched_people)
    except Exception:
        pass

    embedding = llm.embed(user_message)
    results = memory.search(embedding, k=3)
    if results:
        lines.append("Relevant context from past sessions:")
        for r in results:
            parts = [f"- {r['raw_summary']}"]
            if r.get("themes"):
                parts.append(f"  Themes: {', '.join(r['themes'])}")
            if r.get("people"):
                parts.append(f"  People: {', '.join(r['people'])}")
            if r.get("locations"):
                parts.append(f"  Locations: {', '.join(r['locations'])}")
            if r.get("activities"):
                parts.append(f"  Activities: {', '.join(r['activities'])}")
            if r.get("unresolved"):
                parts.append(f"  Unresolved: {r['unresolved']}")
            if r.get("emotional_tone"):
                parts.append(f"  Tone: {r['emotional_tone']}")
            lines.extend(parts)

    return "\n".join(lines)


class MessageIn(BaseModel):
    content: str
    image_b64: Optional[str] = None


class SessionIn(BaseModel):
    starter: Optional[str] = None


# POST /sessions
@router.post("/")
def create_session(body: SessionIn = SessionIn()):
    """Start a new session, append Ollie's opening message from body.starter or from random message, and return the session."""
    session = storage.create_session()
    if body.starter:
        # The starter is Ollie's opening message to the user
        storage.append_message(session["id"], "assistant", body.starter)
    else:
        opening = random.choice(OLLIE_OPENING_MESSAGES)
        storage.append_message(session["id"], "assistant", opening)
    return storage.get_session(session["id"])


# GET /sessions
@router.get("/")
def list_sessions():
    """Return all past sessions (id and message count)."""
    return storage.list_sessions()


# GET /sessions/{session_id}/messages
@router.get("/{session_id}/messages")
def get_messages(session_id: str):
    """Return the full message history for a session."""
    return storage.get_session(session_id)["messages"]


# POST /sessions/{session_id}/messages
@router.post("/{session_id}/messages")
def send_message(session_id: str, body: MessageIn):
    """
    Append the user message, retrieve relevant memories, call the LLM,
    append the assistant response, and return it.
    """
    storage.append_message(session_id, "user", body.content, image_b64=body.image_b64)

    # Immediately capture and update personal entities mentioned by the user
    try:
        people.extract_and_update(session_id, [{"role": "user", "content": body.content}])
    except Exception as exc:
        print(f"[people] Incremental extraction error: {exc}")

    system = OLLIE_SYSTEM_PROMPT
    if _should_retrieve(body.content):
        memory_context = _build_memory_context(body.content)
        if memory_context:
            system = f"{OLLIE_SYSTEM_PROMPT}\n\n{memory_context}"
    messages = storage.get_session(session_id)["messages"]
    response = llm.chat(messages, system=system)

    storage.append_message(session_id, "assistant", response)
    return {"role": "assistant", "content": response}


# POST /sessions/{session_id}/end
@router.post("/{session_id}/end")
def end_session(session_id: str, background_tasks: BackgroundTasks):
    """Mark the session as ended and kick off background summarization."""
    print("Starting background task")
    background_tasks.add_task(summarizer.run, session_id)
    return {"status": "summarizing"}
