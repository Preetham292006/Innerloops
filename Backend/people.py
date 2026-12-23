"""
Entity extraction and memory pipeline for personal contacts ("People in your orbit").

Extracts explicitly mentioned friends, family, colleagues, and acquaintances from
conversations, normalises their details, maintains persistent people memory, and
links them across sessions without hallucinations.
"""

import json
import re
from pathlib import Path
from typing import Optional

import storage

# Common entities, locations, tools, or general words that must never be treated as people.
NON_PEOPLE = {
    "ollie", "ai", "assistant", "bot", "companion",
    "i", "me", "my", "mine", "myself", "we", "us", "our", "ours", "ourselves",
    "you", "your", "yours", "yourself", "yourselves",
    "he", "him", "his", "himself", "she", "her", "hers", "herself",
    "it", "its", "itself", "they", "them", "their", "theirs", "themselves",
    "this", "that", "these", "those", "the", "a", "an",
    "some", "any", "no", "every", "all", "each", "both", "few", "more", "most", "other", "another", "such",
    "what", "which", "who", "whom", "whose", "where", "when", "why", "how",
    "again", "also", "just", "very", "too", "so", "then", "there", "here", "now", "well",
    "someone", "anyone", "everyone", "nobody", "somebody", "anybody",
    "today", "yesterday", "tomorrow", "tonight", "morning", "afternoon", "evening", "night", "day", "week", "month", "year",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    "exam", "exams", "examination", "test", "tests", "assignment", "homework", "class", "course", "quiz",
    "school", "college", "university", "uni", "library", "gym", "work", "job", "office", "hospital", "clinic", "park", "store", "cafe",
    "brisbane", "sydney", "melbourne", "london", "paris", "tokyo", "india", "america", "usa", "uk", "canada",
    "google", "microsoft", "apple", "amazon", "meta", "ollama", "python", "fastapi", "react", "vite", "gemma", "tailwind",
    "stress", "anxiety", "depression", "sadness", "happiness", "joy", "anger", "fear", "fatigue", "mood",
    "orbit", "people", "person", "friend", "friends", "brother", "sister", "mom", "mother", "dad", "father",
    "family", "colleague", "colleagues", "boss", "manager", "doctor", "therapist", "teacher", "professor",
    "thing", "things", "something", "everything", "nothing", "stuff", "life",
    "hello", "hi", "hey", "bye", "goodbye", "thanks", "thank",
}

RELATIONSHIP_MAP = {
    "friend": "Friend",
    "friends": "Friend",
    "true friend": "Friend",
    "true friends": "Friend",
    "best friend": "Friend",
    "close friend": "Friend",
    "good friend": "Friend",
    "brother": "Brother",
    "sister": "Sister",
    "mother": "Mother",
    "mom": "Mother",
    "father": "Father",
    "dad": "Father",
    "cousin": "Cousin",
    "colleague": "Colleague",
    "colleagues": "Colleague",
    "coworker": "Colleague",
    "coworkers": "Colleague",
    "classmate": "Classmate",
    "classmates": "Classmate",
    "study partner": "Classmate",
    "roommate": "Roommate",
    "partner": "Partner",
    "boyfriend": "Partner",
    "girlfriend": "Partner",
    "wife": "Partner",
    "husband": "Partner",
    "therapist": "Therapist",
    "counselor": "Counselor",
    "doctor": "Doctor",
    "mentor": "Mentor",
    "manager": "Manager",
    "boss": "Manager",
}

# Clause splitters that safely terminate name capture
_NAME_DELIMITER_RE = re.compile(
    r"\b(?:again|today|yesterday|tomorrow|tonight|to|for|at|in|on|with|about|because|since|and\s+we|who|that|which|helped)\b",
    re.IGNORECASE,
)


def clean_name(raw: str) -> Optional[str]:
    """Clean and validate a person's name candidate."""
    if not raw:
        return None
    name = raw.strip(" .,!?:;'\"()[]{}").strip()
    # Remove leading prepositions, articles or possessives
    name = re.sub(r"^(?:my|the|a|an|with|to|at|for|about)\s+", "", name, flags=re.IGNORECASE).strip()
    if not name:
        return None

    # Split into words and trim any leading or trailing non-people words
    words = name.split()
    while words and words[-1].lower() in NON_PEOPLE:
        words.pop()
    while words and words[0].lower() in NON_PEOPLE:
        words.pop(0)

    if not words:
        return None

    name = " ".join(words)
    if len(name) < 2 or len(name) > 40:
        return None
    if name.lower() in NON_PEOPLE:
        return None
    # Must contain alphabetic characters
    if not re.search(r"[A-Za-z]", name):
        return None

    # Capitalize appropriately if fully lowercased or uppercased
    if name.islower() or name.isupper():
        parts = [p.capitalize() for p in name.split()]
        name = " ".join(parts)
    return name


def _split_names(names_text: str) -> list[str]:
    """Split comma or 'and' separated names like 'Priya, Arjun and Mia'."""
    # First cut off any trailing clause or prepositional phrases
    chunks = _NAME_DELIMITER_RE.split(names_text)
    primary = chunks[0] if chunks else names_text
    tokens = re.split(r",|\band\b|&", primary, flags=re.IGNORECASE)
    cleaned = []
    for t in tokens:
        c = clean_name(t)
        if c:
            cleaned.append(c)
    return cleaned


def extract_people_from_text(text: str, session_id: str = "") -> list[dict]:
    """
    Extract people candidates using high-precision conversational patterns.
    Recognises names, explicit relationships, and natural conversation context.
    """
    results: list[dict] = []
    lowered = text.lower()

    # Determine if the message establishes a relationship (e.g., 'they are my true friends')
    inferred_rel = ""
    for kw, label in RELATIONSHIP_MAP.items():
        if re.search(rf"\b(?:they are|she is|he is|are|is)\s+(?:my\s+)?(?:true\s+|best\s+|close\s+|good\s+)?{kw}\b", lowered):
            inferred_rel = label
            break

    # Pattern 1: 'people in my orbit are X and Y' / 'person in my orbit is X'
    match = re.search(r"\b(?:people|person)\s+in\s+(?:my|our)\s+orbit\s+(?:are|is)\s+([^.!?\n]+)", text, flags=re.IGNORECASE)
    if match:
        names_chunk = match.group(1)
        # Stop at subsequent clause like 'they are' or 'who are'
        names_chunk = re.split(r"\b(?:they|who|and\s+they)\s+are\b", names_chunk, flags=re.IGNORECASE)[0]
        names = _split_names(names_chunk)
        for n in names:
            rel = inferred_rel or "Friend"
            ctx = f"Identified by the user as a person in their orbit ({rel.lower() if rel else 'close connection'})."
            results.append({"name": n, "relationship": rel, "context": ctx, "session_id": session_id})

    # Pattern 2: 'my [friends/brother/sister/...] [names] helped me ...'
    match = re.search(r"\bmy\s+(friends?|brother|sister|colleagues?|classmates?)\s+([^.!?\n]+?)\s+helped\s+me(?:\s+([^.!?\n]+))?", text, flags=re.IGNORECASE)
    if match:
        rel_word = match.group(1).lower()
        names_chunk = match.group(2)
        help_detail = (match.group(3) or "").strip()
        names = _split_names(names_chunk)
        rel = RELATIONSHIP_MAP.get(rel_word, "Friend" if "friend" in rel_word else rel_word.capitalize())
        ctx = f"User's {rel.lower()} who helped them {help_detail}".strip() if help_detail else f"User's {rel.lower()} who helped them."
        for n in names:
            results.append({"name": n, "relationship": rel, "context": ctx, "session_id": session_id})

    # Pattern 3: Direct apposition 'my [friend/brother/sister] [Name]' (e.g. 'my friend Alex', 'my friends Alex and Sam')
    match = re.search(r"\bmy\s+(?:true\s+|best\s+|close\s+|good\s+)?(friends?|brother|sister|mother|mom|father|dad|cousin|colleague|colleagues|classmates?|roommate|partner|wife|husband)\s+([A-Za-z]+(?:\s+(?:and|&)\s+[A-Za-z]+)?)\b", text, flags=re.IGNORECASE)
    if match:
        rel_word = match.group(1).lower()
        names_chunk = match.group(2)
        names = _split_names(names_chunk)
        rel = RELATIONSHIP_MAP.get(rel_word, rel_word.capitalize())
        for n in names:
            results.append({"name": n, "relationship": rel, "context": f"User explicitly mentioned their {rel.lower()} {n}.", "session_id": session_id})

    # Pattern 4: 'my [relationship] is/are [name(s)]' (e.g. 'my best friend is Rahul', 'my friends are Rohit and Akash')
    match = re.search(r"\bmy\s+(?:true\s+|best\s+|close\s+|good\s+)?(friends?|brother|sister|mother|mom|father|dad|cousin|colleague|classmate|roommate|partner|wife|husband|therapist|doctor)\s+(?:is|are|named?)\s+([^.!?\n]+)", text, flags=re.IGNORECASE)
    if match:
        rel_word = match.group(1).lower()
        names_chunk = match.group(2)
        names_chunk = re.split(r"\b(?:who|which|that|because|since|and\s+we)\b", names_chunk, flags=re.IGNORECASE)[0]
        names = _split_names(names_chunk)
        rel = RELATIONSHIP_MAP.get(rel_word, rel_word.capitalize())
        for n in names:
            results.append({"name": n, "relationship": rel, "context": f"User explicitly identified {n} as their {rel.lower()}.", "session_id": session_id})

    # Pattern 5: 'my [relationship]'s name is [name]' (e.g. 'My brother's name is Karthik')
    match = re.search(r"\bmy\s+(brother|sister|mother|mom|father|dad|friend|cousin|colleague|roommate|partner)'s\s+name\s+is\s+([A-Za-z]+)", text, flags=re.IGNORECASE)
    if match:
        rel_word = match.group(1).lower()
        raw_n = match.group(2)
        name = clean_name(raw_n)
        rel = RELATIONSHIP_MAP.get(rel_word, rel_word.capitalize())
        if name:
            results.append({"name": name, "relationship": rel, "context": f"User's {rel.lower()}.", "session_id": session_id})

    # Pattern 6: 'with my friends/colleagues/brother [name(s)]' (e.g. 'went out with my friends Rohit and Akash')
    match = re.search(r"\bwith\s+my\s+(friends?|brother|sister|colleagues?|classmates?)\s+([^.!?\n]+)", text, flags=re.IGNORECASE)
    if match:
        rel_word = match.group(1).lower()
        names_chunk = match.group(2)
        names = _split_names(names_chunk)
        rel = RELATIONSHIP_MAP.get(rel_word, "Friend" if "friend" in rel_word else rel_word.capitalize())
        for n in names:
            results.append({"name": n, "relationship": rel, "context": f"User spent time with their {rel.lower()} {n}.", "session_id": session_id})

    # Pattern 7: 'I study with Priya and Arjun' / 'study with [name]'
    match = re.search(r"\b(?:study|studied|studying|hanging\s+out|hang\s+out|hung\s+out)\s+with\s+([^.!?\n]+)", text, flags=re.IGNORECASE)
    if match:
        names_chunk = match.group(1)
        names = _split_names(names_chunk)
        for n in names:
            rel = inferred_rel or ("Classmate" if "study" in lowered else "Friend")
            results.append({"name": n, "relationship": rel, "context": f"User studies and spends time with {n}.", "session_id": session_id})

    # Pattern 8: '[Name] helped me prepare for / with [something]' (e.g. 'Sam helped me prepare for my examination')
    match = re.search(r"\b([A-Za-z]+)\s+helped\s+me\s+(?:prepare\s+for|study\s+for|with|to)\s+([^.!?\n]+)", text, flags=re.IGNORECASE)
    if match:
        raw_n = match.group(1)
        task = match.group(2).strip()
        name = clean_name(raw_n)
        if name:
            rel = inferred_rel or ""
            ctx = f"Helped user with {task}."
            results.append({"name": name, "relationship": rel, "context": ctx, "session_id": session_id})

    # Pattern 9: Mention without stated relationship: 'talking to/with [Name]', 'met with [Name]'
    match = re.search(r"\b(?:talking\s+to|talked\s+to|spoke\s+with|met\s+with|chatted\s+with|caught\s+up\s+with)\s+([A-Za-z]+)\b", text, flags=re.IGNORECASE)
    if match:
        raw_n = match.group(1)
        name = clean_name(raw_n)
        if name and name.lower() not in NON_PEOPLE:
            results.append({"name": name, "relationship": inferred_rel or "", "context": f"User mentioned talking or meeting with {name}.", "session_id": session_id})

    # Pattern 10: Recognition of previously known contacts mentioned by name
    known_people = storage.get_people()
    for kp in known_people:
        kp_name = kp.get("name", "")
        if kp_name and len(kp_name) >= 3 and kp_name.lower() not in NON_PEOPLE:
            if re.search(rf"\b{re.escape(kp_name)}\b", text, flags=re.IGNORECASE):
                # Known contact mentioned again
                results.append({
                    "name": kp_name,
                    "relationship": kp.get("relationship", ""),
                    "context": f"User mentioned {kp_name} in conversation.",
                    "session_id": session_id,
                })

    # Deduplicate within this single extraction turn
    unique_results: dict[str, dict] = {}
    for r in results:
        k = r["name"].lower()
        if k not in unique_results:
            unique_results[k] = r
        else:
            # Upgrade relationship if new record has one
            if r["relationship"] and not unique_results[k]["relationship"]:
                unique_results[k]["relationship"] = r["relationship"]
            # Combine context if richer
            if r["context"] and r["context"] not in unique_results[k]["context"]:
                unique_results[k]["context"] = f"{unique_results[k]['context']} {r['context']}".strip()

    return list(unique_results.values())


def extract_people_from_messages(messages: list[dict], session_id: str = "") -> list[dict]:
    """Extract people candidates across all user messages in a session."""
    all_extracted: list[dict] = []
    for msg in messages:
        if msg.get("role") == "user":
            content = msg.get("content", "")
            if content:
                found = extract_people_from_text(content, session_id=session_id)
                all_extracted.extend(found)

    # Consolidate across messages in this session
    consolidated: dict[str, dict] = {}
    for item in all_extracted:
        k = item["name"].lower()
        if k not in consolidated:
            consolidated[k] = dict(item)
            consolidated[k]["mentions"] = 1
        else:
            consolidated[k]["mentions"] += 1
            if item["relationship"] and not consolidated[k]["relationship"]:
                consolidated[k]["relationship"] = item["relationship"]
            if item["context"] and item["context"] not in consolidated[k]["context"]:
                consolidated[k]["context"] = f"{consolidated[k]['context']} {item['context']}".strip()

    return list(consolidated.values())


def extract_and_update(session_id: str, messages: list[dict]) -> list[dict]:
    """
    Extract people from session messages and persist any new/updated contacts.
    Returns the updated global list of people.
    """
    extracted = extract_people_from_messages(messages, session_id=session_id)
    if extracted:
        return storage.merge_people(extracted, session_id=session_id)
    return storage.get_people()


def backfill_all_sessions() -> list[dict]:
    """
    Scan all historical sessions on disk, extract mentioned people,
    and update persistent people memory. Safe to run repeatedly.
    """
    sessions_dir = storage.SESSIONS_DIR
    if not sessions_dir.exists():
        return storage.get_people()

    # Sort session files chronologically
    session_files = sorted(sessions_dir.glob("*.json"), key=lambda p: p.stat().st_mtime)
    for p in session_files:
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            s_id = data.get("id", p.stem)
            messages = data.get("messages", [])
            if messages:
                extracted = extract_people_from_messages(messages, session_id=s_id)
                if extracted:
                    storage.merge_people(extracted, session_id=s_id)
        except Exception as e:
            print(f"[backfill] Error processing {p.name}: {e}")

    return storage.get_people()
