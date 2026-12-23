# innerlooop

> Your thoughts, understood — not just stored.

---

## What is it?

innerlooop is a conversational journaling app powered by an on-device LLM. It's not a place to write entries — it's a space to think out loud with something that listens, remembers, and actually understands you over time.

No data ever leaves your device. No cloud. No risk.

---

## The problem with journaling today

Most journaling apps are glorified text editors. They store what you write, maybe tag it, maybe surface a memory. But they don't *know* you. Every session starts from zero.

The blank page is also the enemy. For people dealing with overthinking, procrastination, or just needing someone to talk to — staring at an empty text field doesn't help. It adds friction at the exact moment you need the least of it.

---

## How innerlooop is different

### 1. It's a conversation, not a form
Instead of writing at a blank page, the user talks to innerlooop. It asks questions, follows threads, and helps the user articulate what they're actually feeling. The conversation *is* the journal entry.

### 2. It remembers, so you don't have to explain yourself every time
After each session, innerlooop builds a private understanding of the user — stored as structured notes on-device. It tracks patterns, recurring themes, things the user mentioned in passing, unresolved tensions. This works in the background to make every future conversation more contextual and personal.

> "How did that difficult conversation you were avoiding last week go?"

This is what it feels like to have a friend who actually paid attention.

### 3. It adapts to what you need
Whether the user is overthinking a decision, procrastinating on something important, or just needs moral support — innerlooop figures out what kind of conversation is needed and adjusts. No mode-switching, no menus. Just a natural conversation that meets you where you are.

### 4. It frames things positively
innerlooop never wallows. Even when a user is venting or describing something hard, Ollie redirects toward growth, agency, and forward motion. The tone is never clinical, never dismissive, and never bleak. It validates without amplifying negativity. The goal is for the user to leave every session feeling slightly more capable than when they arrived.

### 5. Conversation starters remove the blank-page problem
The UI never opens to an empty state. Ollie always has something to say — a prompt, a follow-up question, or a callback to something from a past session. Starters are LLM-generated using the user's profile and introspection, surfaced as tappable suggestions so the user can jump in with one tap.

Examples:
- *"You mentioned feeling behind on something last time — want to pick that thread back up?"*
- *"What's one small thing that went well today?"*
- *"Is there something on your mind you haven't said out loud yet?"*

### 6. Your self-portrait, synthesised
After enough sessions, innerlooop synthesises a holistic introspection from the user's journaling history — interests, achievements, recurring emotional patterns, the people in their orbit, and their inner landscape over time. The user can view and regenerate this on the Introspection page.

### 7. Fully on-device
Powered by Gemma 4, everything runs locally. The LLM, the memory, the understanding — none of it touches a server. This is a genuine privacy guarantee, not a marketing claim.

---

## The persona — Ollie the Otter

innerlooop's companion is **Ollie**, an otter. Ollie has a consistent visual identity and personality across the app — curious, warm, and genuinely interested in what you have to say. Otters are playful but grounded, social but not overwhelming. That's the energy.

Ollie is not a chatbot avatar slapped on a chat window. Ollie is the reason the app feels like a conversation rather than a form. The name and character are fixed — the relationship you build with Ollie is the variable.

Otter puns are woven throughout — in Ollie's responses, UI copy, empty states, and loading messages. Not overdone, but present enough to make the app feel alive and a little playful. Think: *"I'm all ears (and whiskers)"*, *"otter-ly glad you're here"*, *"let's dive in"*. The puns serve the tone — they signal that this is a safe, light space, even when the conversations get heavy.

---

## Target user

Primarily younger adults who:
- Feel overwhelmed, anxious, or stuck and don't know how to process it
- Have never journaled because the blank page is too intimidating
- Are skeptical of apps that store their most personal thoughts in the cloud
- Want support that feels personal, not generic

---

## What the user should feel after the first session

Not "I wrote in my journal today." But — *something actually understands me, and it didn't need me to spell everything out.*

---

## Background LLM processing

### Per-session (async, post-session)

After each session ends, a background job extracts a structured summary:

| Field | What it captures |
|---|---|
| `themes` | 1-3 short topic tags |
| `unresolved` | Any open thread or unresolved feeling |
| `emotional_tone` | The user's overall emotional state |
| `people` | Real people mentioned, with brief context |
| `locations` | Specific places mentioned |
| `activities` | Activities or events discussed |
| `raw_summary` | 3-4 sentence plain-English summary |

The summary is embedded and upserted into a FAISS index for semantic memory recall.

### Periodic introspection

On demand, innerlooop synthesises the last 10 session summaries into a holistic self-portrait:

| Field | What it captures |
|---|---|
| `interests_hobbies` | Topics, activities, and subjects the user lights up about |
| `achievements` | Things the user has accomplished or is proud of |
| `current_focus` | What the user seems most preoccupied with across recent sessions |
| `current_feeling` | The dominant emotional tone across recent sessions |
| `mental_health_profile` | Longitudinal patterns: recurring struggles, coping strategies, resilience signals |
| `people` | People who appear across sessions |
| `emotional_themes` | Recurring emotional patterns or correlations (e.g. "exercise → better mood", "Sunday evenings → anxiety spikes") |

This lives in `introspection.json` and is viewable on the Introspection page. Conversation starters are generated from this data.

---

## Tech

| Layer | Choice |
|---|---|
| LLM | Gemma 4 (on-device via Ollama) |
| Backend | FastAPI + FAISS |
| Frontend | React (Vite) + Tailwind CSS |
| Desktop | Electron wrapper |
| Memory | FAISS semantic index + JSON files on-device |
| Background processing | FastAPI BackgroundTasks |

---

## What's been built

**Core**
- Conversational chat interface — messages, not a text editor
- Session history the user can scroll back through (past conversations in sidebar)
- Conversation starters ("Ripples") surfaced at the start of each session, LLM-generated from profile + introspection
- Ollie the otter mascot with consistent visual identity
- Background LLM summarization after sessions (summary + FAISS upsert)
- Keyword-triggered FAISS memory retrieval injected into Ollie's context
- Positive, forward-looking tone baked into Ollie's system prompt
- On-device, private by default
- Image attachment and drag-and-drop in the chat interface
- User-visible Introspection page (synthesised self-portrait from last 10 sessions)
- Electron desktop app wrapper

**Possible next steps**
- Proactive check-ins initiated by Ollie between sessions
- Voice input
- Currents and Archives pages

---

## Name

**innerlooop** — you're always in the loop with yourself. Three o's. It's a detail, like the app.
