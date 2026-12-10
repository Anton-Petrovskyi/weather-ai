# ADR-007: Saving places by postcode, from the local map only

**Status:** Accepted (2026-12-10).

## Context

Users want routines and questions about places beyond home and work ("I cycle from work to the gym"). A place needs coordinates and a forecast region. A real geocoder (postcodes.io, Google) would be an extra outbound call carrying the user's addresses, which the POC rules forbid.

## Decision

- New intent kind `save_place` with a nullable `place: { name, postcode }` (name ≤ 40 characters). Both are free text: code cleans the name (drops a leading "the"/"my") and normalises the postcode. A full postcode ("SW4 0AA", "sw40aa") is reduced to its outward code ("SW4") for the lookup.
- Places are located **only** from the local postcode map (`src/providers/places/postcode-map.ts`, about 18 outward codes with approximate centroids, an area name and one of the mock weather regions). An unknown code is refused with a few known ones as examples. No geocoding.
- The chat asks first: 'Save "Gym" at SW4 0AA (Clapham)?' with Save/Cancel; the row is inserted only after Save, and the name is checked again then. The keyword fallback understands "my <name> is at|in <postcode>" and "save <postcode> as <name>", so saving works with no LLM.
- A saved place gets `kind = 'saved'`, its name lower-cased as an alias, and the full postcode the user gave (else the outward code). Names must not clash with the user's own labels or aliases. Place resolution also tries a reference without a leading "the"/"my", so "the gym" finds "Gym".
- The "Your places" panel lists the user's places and the public ones, adds a place from a postcode picker and deletes saved places. Home and work can't be deleted ("home" and "work" in the chat depend on them). A place used by any routine, even a paused one, can't be deleted: the routine row still references it.

## Consequences

- Nothing new goes to the LLM: it still sees only the user's message and place labels.
- Users can only save places in the handful of mapped areas; the production path swaps the map for a geocoder behind the same places provider (see `docs/architecture.md`).
- Two places in the same outward code share one centroid; fine for a regional forecast.
