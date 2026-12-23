from fastapi import APIRouter, HTTPException

import introspection as introspection_pipeline
import people
import storage

router = APIRouter()


# GET /profile
@router.get("/")
def get_profile():
    """Return the static user profile (name, age, location, occupation, timezone)."""
    return storage.get_profile()


# GET /profile/people
@router.get("/people")
def get_people():
    """Return the list of people in the user's orbit from persistent memory."""
    return storage.get_people()


# POST /profile/people/backfill
@router.post("/people/backfill")
def backfill_people():
    """Scan historical sessions, extract mentioned people, and update people memory."""
    return people.backfill_all_sessions()


# GET /profile/introspection
@router.get("/introspection")
def get_introspection():
    """Return the evolving user introspection (interests, emotional themes, etc.)."""
    return storage.get_introspection()


# POST /profile/introspection
@router.post("/introspection")
def create_introspection():
    """
    Generate a fresh introspection from the last 10 session summaries and persist it.
    Returns the newly generated introspection.
    Intended to be called weekly (e.g. via a cron job) or on demand.
    """
    try:
        result = introspection_pipeline.run()
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Introspection generation failed: {str(e)}")
    return result
