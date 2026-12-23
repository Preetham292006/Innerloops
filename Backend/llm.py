"""
Ollama client — chat completions and embeddings via langchain-ollama.
Ollama must be running locally with Gemma 4 and the embedding model pulled.
"""

import os
from typing import Optional

import requests
from langchain_ollama import ChatOllama, OllamaEmbeddings
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
CHAT_MODEL = "gemma4"
EMBED_MODEL = "nomic-embed-text-v2-moe"

_chat_model = ChatOllama(model=CHAT_MODEL, temperature=0.7)
_embed_model = OllamaEmbeddings(model=EMBED_MODEL)


def list_installed_models() -> list[str]:
    """Return names for locally installed Ollama models."""
    try:
        response = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=5)
        response.raise_for_status()
        payload = response.json() or {}
        models = payload.get("models") or []
        return [m.get("name") for m in models if isinstance(m, dict) and m.get("name")]
    except Exception:
        return []


def get_model_status() -> dict:
    """Return a lightweight summary of Ollama availability and model readiness."""
    installed = list_installed_models()
    model_names = {name.lower() for name in installed}
    chat_available = any(name.lower() == CHAT_MODEL.lower() or name.lower().startswith(f"{CHAT_MODEL.lower()}:") for name in model_names)
    embed_available = any(name.lower() == EMBED_MODEL.lower() or name.lower().startswith(f"{EMBED_MODEL.lower()}:") for name in model_names)

    return {
        "service_available": bool(installed) or _is_ollama_responding(),
        "chat_model_available": chat_available,
        "embed_model_available": embed_available,
        "installed_models": sorted(installed),
        "chat_model": CHAT_MODEL,
        "embed_model": EMBED_MODEL,
        "ollama_url": OLLAMA_BASE_URL,
    }


def _is_ollama_responding() -> bool:
    try:
        response = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=3)
        return response.status_code == 200
    except Exception:
        return False


def chat(messages: list[dict], system: Optional[str] = None) -> str:
    """
    Send a list of {role, content} messages and return the full response string.
    Optionally prepend a system prompt.
    """
    lc_messages = []
    if system:
        lc_messages.append(SystemMessage(content=system))
    for m in messages:
        if m["role"] == "user":
            if m.get("image_b64"):
                lc_messages.append(HumanMessage(content=[
                    {"type": "text", "text": m["content"]},
                    {"type": "image_url", "image_url": f"data:image/jpeg;base64,{m['image_b64']}"},
                ]))
            else:
                lc_messages.append(HumanMessage(content=m["content"]))
        elif m["role"] == "assistant":
            lc_messages.append(AIMessage(content=m["content"]))

    try:
        return _chat_model.invoke(lc_messages).content
    except Exception as exc:
        lower_message = str(exc).lower()
        if "not found" in lower_message or "model" in lower_message and "not found" in lower_message:
            raise RuntimeError(f"Ollama model '{CHAT_MODEL}' is not available. Pull it with `ollama pull {CHAT_MODEL}`.") from exc
        if "connection" in lower_message or "failed to fetch" in lower_message or "localhost:11434" in lower_message:
            raise RuntimeError("Ollama is not responding on http://localhost:11434.") from exc
        raise RuntimeError("AI generation failed while contacting Ollama.") from exc


def embed(text: str) -> list[float]:
    """
    Return a float vector for the given text.
    """
    try:
        return _embed_model.embed_query(text)
    except Exception as exc:
        lower_message = str(exc).lower()
        if "not found" in lower_message or "model" in lower_message and "not found" in lower_message:
            raise RuntimeError(f"Ollama embedding model '{EMBED_MODEL}' is not available. Pull it with `ollama pull {EMBED_MODEL}`.") from exc
        if "connection" in lower_message or "failed to fetch" in lower_message or "localhost:11434" in lower_message:
            raise RuntimeError("Ollama is not responding on http://localhost:11434.") from exc
        raise RuntimeError("Embedding generation failed while contacting Ollama.") from exc
