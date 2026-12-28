import os
import re
import time
import sys
import requests
from datetime import date
from dotenv import load_dotenv

load_dotenv()

NOTION_TOKEN = os.getenv("NOTION_TOKEN")
TMDB_READ_TOKEN = os.getenv("TMDB_READ_TOKEN")
MOVIES_DB_ID = os.getenv("MOVIES_DB_ID")
BOOKS_DB_ID = os.getenv("BOOKS_DB_ID")
CREATORS_DB_ID = os.getenv("CREATORS_DB_ID")
GOALS_DB_ID = os.getenv("GOALS_DB_ID")
GOOGLE_BOOKS_API_KEY = os.getenv("GOOGLE_BOOKS_API_KEY")

# Adjust column names here ONLY if yours differ in Notion
COLS = {
    "movies": {
        "title": "Title",
        "photo" : "Pic",
        "type": "Type",
        "platform": "Platform",
        "director": "Director",
        "writer": "Writer",
        "cast": "Top Cast",
        "genre": "Genre",
        "language": "Language",
        "imdb": "IMDB Scoring",
        "status": "Status",
        "current_ep": "Current Ep",
        "total_eps": "Total Eps",
        "year": "Year",
    },
    "books": {
        "title": "Title",
        "photo": "Pic",
        "author": "Author",
        "status": "Status",
        "format": "Format",
        "genre": "Genre",
        "current_page": "Current Page",
        "total_pages": "Total Pages",
        "year": "Year",
    },
    "creators": {
        "name": "Name",
        "role": "Role",
        "photo": "Photo",
    },
}

NOTION_HEADERS = {
    "Authorization": f"Bearer {NOTION_TOKEN}",
    "Notion-Version": "2022-06-28",
    "Content-Type": "application/json",
}

TMDB_HEADERS = {
    "Authorization": f"Bearer {TMDB_READ_TOKEN}",
    "Accept": "application/json",
}

TMDB_IMG_BASE = "https://image.tmdb.org/t/p/w500"
TYPE_MAP = {
    "movie": ("movie", "Movie"),
    "film": ("movie", "Movie"),
    "drama": ("tv", "Drama"),
    "sitcom": ("tv", "Sitcom"),
    "show": ("tv", "Show"),
    "variety": ("tv", "Show"),
    "anime": ("tv", "Anime"),
    "doc": ("movie", "Doc"),
}
PLATFORM_MAP = {
    "netflix": "Netflix",
    "iyifan": "Iyifan",
    "cinema": "Cinema",
    "other": "Other",
}
LANG_MAP = {
    "en": "English",
    "zh": "Chinese",
    "cn": "Chinese",
    "ko": "Korean",
    "ja": "Japanese",
    "ms": "Malay",
    "th": "Thai",
    "fr": "French",
    "es": "Spanish",
}

SCHEMA_CACHE = {}
CREATOR_CACHE = {}


def check_env():
    missing = [
        k for k in ("NOTION_TOKEN", "TMDB_READ_TOKEN", "MOVIES_DB_ID", "CREATORS_DB_ID")
        if not os.getenv(k)
    ]
    if missing:
        print(f"Missing in .env: {', '.join(missing)}")
        sys.exit(1)


# ---------- Notion Helpers ----------

def get_db_schema(db_id: str) -> dict:
    if db_id in SCHEMA_CACHE:
        return SCHEMA_CACHE[db_id]
    r = requests.get(f"https://api.notion.com/v1/databases/{db_id}", headers=NOTION_HEADERS)
    r.raise_for_status()
    props = r.json().get("properties", {})
    SCHEMA_CACHE[db_id] = {name: meta["type"] for name, meta in props.items()}
    return SCHEMA_CACHE[db_id]


def query_all_pages(db_id: str) -> list:
    pages = []
    payload = {"page_size": 100}
    while True:
        r = requests.post(
            f"https://api.notion.com/v1/databases/{db_id}/query",
            headers=NOTION_HEADERS,
            json=payload,
        )
        r.raise_for_status()
        data = r.json()
        pages.extend(data.get("results", []))
        if not data.get("has_more"):
            break
        payload["start_cursor"] = data["next_cursor"]
    return pages


def get_title_text(page: dict, prop_name: str) -> str:
    prop = page.get("properties", {}).get(prop_name, {})
    items = prop.get("title", [])
    return "".join(t.get("plain_text", "") for t in items).strip()


def get_prop_value_empty(page: dict, prop_name: str) -> bool:
    prop = page.get("properties", {}).get(prop_name)
    if not prop:
        return True
    ptype = prop["type"]
    val = prop.get(ptype)
    if val is None:
        return True
    if isinstance(val, (list, dict, str)):
        return len(val) == 0
    return False


def format_prop(schema: dict, name: str, value):
    """Formats a value to match the actual Notion column type."""
    if value is None or name not in schema:
        return None
    ptype = schema[name]
    if ptype == "title":
        return {"title": [{"text": {"content": str(value)}}]}
    if ptype == "rich_text":
        text = ", ".join(value) if isinstance(value, list) else str(value)
        return {"rich_text": [{"text": {"content": text[:2000]}}]}
    if ptype == "number":
        return {"number": value}
    if ptype == "select":
        return {"select": {"name": str(value)}}
    if ptype == "status":
        return {"status": {"name": str(value)}}
    if ptype == "multi_select":
        items = value if isinstance(value, list) else [value]
        return {"multi_select": [{"name": str(x)} for x in items if x]}
    if ptype == "url":
        return {"url": str(value)}
    if ptype == "files":
        return {
            "files": [{
                "name": "image",
                "type": "external",
                "external": {"url": str(value)},
            }]
        }
    if ptype == "relation":
        ids = value if isinstance(value, list) else [value]
        return {"relation": [{"id": pid} for pid in ids if pid]}
    return None


def find_current_year_goal_id() -> str | None:
    if not GOALS_DB_ID:
        return None
    target_year = str(date.today().year)
    pages = query_all_pages(GOALS_DB_ID)
    for p in pages:
        for prop in p.get("properties", {}).values():
            if prop["type"] == "title":
                title = "".join(t.get("plain_text", "") for t in prop.get("title", []))
                if target_year in title:
                    return p["id"]
    return None


def load_creator_cache():
    pages = query_all_pages(CREATORS_DB_ID)
    name_col = COLS["creators"]["name"]
    role_col = COLS["creators"]["role"]
    for p in pages:
        name = get_title_text(p, name_col)
        if not name:
            continue
        existing_roles = [
            opt["name"]
            for opt in p.get("properties", {}).get(role_col, {}).get("multi_select", [])
        ]
        CREATOR_CACHE[name.lower()] = {
            "id": p["id"],
            "name": name,
            "roles": set(existing_roles),
            "photo_empty": get_prop_value_empty(p, COLS["creators"]["photo"]),
        }


def upsert_creator(name: str, role: str, photo_url: str | None = None) -> str:
    """Finds an existing creator by name or creates a new one; merges Role and fills empty Photo."""
    schema = get_db_schema(CREATORS_DB_ID)
    key = name.strip().lower()
    cc = COLS["creators"]

    if key in CREATOR_CACHE:
        entry = CREATOR_CACHE[key]
        updates = {}
        if role and role not in entry["roles"]:
            entry["roles"].add(role)
            formatted = format_prop(schema, cc["role"], sorted(entry["roles"]))
            if formatted:
                updates[cc["role"]] = formatted
        if photo_url and entry["photo_empty"]:
            formatted = format_prop(schema, cc["photo"], photo_url)
            if formatted:
                updates[cc["photo"]] = formatted
                entry["photo_empty"] = False
        if updates:
            requests.patch(
                f"https://api.notion.com/v1/pages/{entry['id']}",
                headers=NOTION_HEADERS,
                json={"properties": updates},
            ).raise_for_status()
        return entry["id"]

    props = {cc["name"]: format_prop(schema, cc["name"], name.strip())}
    if role:
        props[cc["role"]] = format_prop(schema, cc["role"], [role])
    if photo_url:
        p_prop = format_prop(schema, cc["photo"], photo_url)
        if p_prop:
            props[cc["photo"]] = p_prop

    payload = {
        "parent": {"database_id": CREATORS_DB_ID},
        "properties": {k: v for k, v in props.items() if v is not None},
    }
    if photo_url:
        payload["cover"] = {"type": "external", "external": {"url": photo_url}}

    r = requests.post("https://api.notion.com/v1/pages", headers=NOTION_HEADERS, json=payload)
    r.raise_for_status()
    page_id = r.json()["id"]
    CREATOR_CACHE[key] = {
        "id": page_id,
        "name": name.strip(),
        "roles": {role} if role else set(),
        "photo_empty": not bool(photo_url),
    }
    return page_id


# ---------- TMDB Helpers ----------

def tmdb_get(path: str, params: dict | None = None) -> dict:
    r = requests.get(f"https://api.themoviedb.org/3{path}", headers=TMDB_HEADERS, params=params)
    r.raise_for_status()
    return r.json()


def fetch_tmdb_media(title: str, media_kind: str | None = None) -> dict | None:
    """Searches TMDB (movie, tv, or multi) and returns normalized metadata + credits."""
    clean_title = re.sub(r"\s*[:：]\s*Season\s*\d+.*$", "", title, flags=re.IGNORECASE)
    clean_title = re.sub(r"\s*\([^)]*\)", "", clean_title).strip() or title

    if media_kind in ("movie", "tv"):
        results = tmdb_get(f"/search/{media_kind}", {"query": clean_title}).get("results", [])
        if not results:
            return None
        item = results[0]
        kind = media_kind
    else:
        results = tmdb_get("/search/multi", {"query": clean_title}).get("results", [])
        results = [x for x in results if x.get("media_type") in ("movie", "tv")]
        if not results:
            return None
        item = results[0]
        kind = item["media_type"]

    tmdb_id = item["id"]
    details = tmdb_get(f"/{kind}/{tmdb_id}", {"append_to_response": "credits"})
    credits = details.get("credits", {})
    crew = credits.get("crew", [])
    cast = credits.get("cast", [])

    # Directors (or TV creators)
    if kind == "movie":
        directors = [
            {"name": c["name"], "photo": f"{TMDB_IMG_BASE}{c['profile_path']}" if c.get("profile_path") else None}
            for c in crew if c.get("job") == "Director"
        ][:2]
    else:
        creators = details.get("created_by", [])
        directors = [
            {"name": c["name"], "photo": f"{TMDB_IMG_BASE}{c['profile_path']}" if c.get("profile_path") else None}
            for c in creators
        ][:2]

    # Writers
    writers = []
    seen_w = set()
    for c in crew:
        if c.get("department") == "Writing" and c["name"] not in seen_w:
            seen_w.add(c["name"])
            writers.append({
                "name": c["name"],
                "photo": f"{TMDB_IMG_BASE}{c['profile_path']}" if c.get("profile_path") else None,
            })
        if len(writers) >= 2:
            break

    # Top 4 Cast
    top_cast = [
        {"name": c["name"], "photo": f"{TMDB_IMG_BASE}{c['profile_path']}" if c.get("profile_path") else None}
        for c in cast[:4]
    ]

    raw_lang = details.get("original_language", "")
    lang = LANG_MAP.get(raw_lang, raw_lang.upper() if raw_lang else None)
    poster = f"{TMDB_IMG_BASE}{details['poster_path']}" if details.get("poster_path") else None
    score = round(details.get("vote_average", 0), 1) or None
    genres = [g["name"] for g in details.get("genres", [])]
    total_eps = 1 if kind == "movie" else (details.get("number_of_episodes") or 1)

    return {
        "kind": kind,
        "title": details.get("title") or details.get("name") or title,
        "poster": poster,
        "genres": genres,
        "language": lang,
        "score": score,
        "total_eps": total_eps,
        "directors": directors,
        "writers": writers,
        "cast": top_cast,
    }


def fetch_tmdb_person(name: str) -> dict | None:
    results = tmdb_get("/search/person", {"query": name}).get("results", [])
    if not results:
        return None
    p = results[0]
    dept = p.get("known_for_department", "")
    role_map = {"Acting": "Actor", "Directing": "Director", "Writing": "Writer"}
    return {
        "photo": f"{TMDB_IMG_BASE}{p['profile_path']}" if p.get("profile_path") else None,
        "role": role_map.get(dept, "Creator"),
    }


# ---------- Google Books Helper ----------

def fetch_open_library_book(title: str) -> dict | None:
    try:
        r = requests.get(
            "https://openlibrary.org/search.json",
            params={"title": title, "limit": 1},
            headers={"User-Agent": "NotionMediaTracker/1.0"},
            timeout=10,
        )
        r.raise_for_status()
        docs = r.json().get("docs", [])
        if not docs:
            return None
        doc = docs[0]
        cover_id = doc.get("cover_i")
        return {
            "title": doc.get("title", title),
            "authors": doc.get("author_name", []),
            "pages": doc.get("number_of_pages_median"),
            "genres": doc.get("subject", [])[:3],
            "cover": f"https://covers.openlibrary.org/b/id/{cover_id}-L.jpg" if cover_id else None,
        }
    except Exception as e:
        print(f"  [openlibrary error] {e}")
        return None


def fetch_google_book(title: str) -> dict | None:
    params = {"q": f"intitle:{title}", "maxResults": 1}
    if GOOGLE_BOOKS_API_KEY:
        params["key"] = GOOGLE_BOOKS_API_KEY

    try:
        r = requests.get("https://www.googleapis.com/books/v1/volumes", params=params, timeout=10)
        if r.status_code == 429:
            print("  [google books 429] Rate limited — trying Open Library...")
            return fetch_open_library_book(title)
        r.raise_for_status()
        items = r.json().get("items", [])
        if not items:
            return fetch_open_library_book(title)
        info = items[0].get("volumeInfo", {})
        cover = info.get("imageLinks", {}).get("thumbnail")
        if cover:
            cover = cover.replace("http://", "https://")
        return {
            "title": info.get("title", title),
            "authors": info.get("authors", []),
            "pages": info.get("pageCount"),
            "genres": info.get("categories", [])[:3],
            "cover": cover,
        }
    except Exception as e:
        print(f"  [google books error] {e} — trying Open Library...")
        return fetch_open_library_book(title)

# ---------- Commands ----------

def add_movie_or_show(type_arg: str, title: str, platform_arg: str = "other"):
    tmdb_kind, notion_type = TYPE_MAP.get(type_arg.lower(), ("movie", "Movie"))
    notion_platform = PLATFORM_MAP.get(platform_arg.lower(), platform_arg.title())

    print(f"Searching TMDB ({tmdb_kind}) for '{title}'...")
    meta = fetch_tmdb_media(title, tmdb_kind)
    if not meta:
        print("No match found on TMDB.")
        return

    load_creator_cache()
    schema = get_db_schema(MOVIES_DB_ID)
    mc = COLS["movies"]

    dir_ids = [upsert_creator(p["name"], "Director", p["photo"]) for p in meta["directors"]]
    cast_ids = [upsert_creator(p["name"], "Actor", p["photo"]) for p in meta["cast"]]
    writer_val = (
        [upsert_creator(p["name"], "Writer", p["photo"]) for p in meta["writers"]]
        if schema.get(mc["writer"]) == "relation"
        else [p["name"] for p in meta["writers"]]
    )

    props = {
        mc["title"]: format_prop(schema, mc["title"], meta["title"]),
        mc["photo"]: format_prop(schema, mc["photo"], meta["poster"]),
        mc["type"]: format_prop(schema, mc["type"], notion_type),
        mc["platform"]: format_prop(schema, mc["platform"], notion_platform),
        mc["genre"]: format_prop(schema, mc["genre"], meta["genres"]),
        mc["language"]: format_prop(schema, mc["language"], meta["language"]),
        mc["imdb"]: format_prop(schema, mc["imdb"], meta["score"]),
        mc["total_eps"]: format_prop(schema, mc["total_eps"], meta["total_eps"]),
        mc["current_ep"]: format_prop(schema, mc["current_ep"], 0),
        mc["status"]: format_prop(schema, mc["status"], "Watchlist"),
        mc["director"]: format_prop(schema, mc["director"], dir_ids),
        mc["writer"]: format_prop(schema, mc["writer"], writer_val),
        mc["cast"]: format_prop(schema, mc["cast"], cast_ids),
    }

    goal_id = find_current_year_goal_id()
    if goal_id:
        props[mc["year"]] = format_prop(schema, mc["year"], [goal_id])

    payload = {
        "parent": {"database_id": MOVIES_DB_ID},
        "properties": {k: v for k, v in props.items() if v is not None},
    }
    if meta["poster"]:
        payload["cover"] = {"type": "external", "external": {"url": meta["poster"]}}

    r = requests.post("https://api.notion.com/v1/pages", headers=NOTION_HEADERS, json=payload)
    r.raise_for_status()
    print(f"Added '{meta['title']}' ({notion_type}, {meta['total_eps']} ep(s), score {meta['score']}).")


def add_book(title: str, format_arg: str = "kindle"):
    if not BOOKS_DB_ID:
        print("Missing BOOKS_DB_ID in .env")
        return

    print(f"Searching Google Books for '{title}'...")
    meta = fetch_google_book(title)
    if not meta:
        print("No match found on Google Books.")
        return

    load_creator_cache()
    schema = get_db_schema(BOOKS_DB_ID)
    bc = COLS["books"]

    author_ids = [upsert_creator(a, "Author", None) for a in meta["authors"]]
    props = {
        bc["title"]: format_prop(schema, bc["title"], meta["title"]),
        bc["photo"]: format_prop(schema, bc["photo"], meta["cover"]),
        bc["author"]: format_prop(schema, bc["author"], author_ids),
        bc["format"]: format_prop(schema, bc["format"], format_arg.title()),
        bc["genre"]: format_prop(schema, bc["genre"], meta["genres"]),
        bc["total_pages"]: format_prop(schema, bc["total_pages"], meta["pages"]),
        bc["current_page"]: format_prop(schema, bc["current_page"], 0),
        bc["status"]: format_prop(schema, bc["status"], "To Read"),
    }

    goal_id = find_current_year_goal_id()
    if goal_id:
        props[bc["year"]] = format_prop(schema, bc["year"], [goal_id])

    payload = {
        "parent": {"database_id": BOOKS_DB_ID},
        "properties": {k: v for k, v in props.items() if v is not None},
    }
    if meta["cover"]:
        payload["cover"] = {"type": "external", "external": {"url": meta["cover"]}}

    r = requests.post("https://api.notion.com/v1/pages", headers=NOTION_HEADERS, json=payload)
    r.raise_for_status()
    print(f"Added book '{meta['title']}' ({meta['pages'] or '?'} pages).")


def backfill():
    print("Loading Creators cache...")
    load_creator_cache()
    m_schema = get_db_schema(MOVIES_DB_ID)
    mc = COLS["movies"]

    print("\n--- Backfilling Movies & Series ---")
    movies = query_all_pages(MOVIES_DB_ID)
    for page in movies:
        title = get_title_text(page, mc["title"])
        if not title:
            continue

        # Detect movie vs tv hint from existing Type select
        type_sel = page.get("properties", {}).get(mc["type"], {}).get("select")
        type_name = type_sel["name"].lower() if type_sel else ""
        kind_hint = TYPE_MAP.get(type_name, (None, None))[0]

        print(f"Checking '{title}'...")
        meta = fetch_tmdb_media(title, kind_hint)
        if not meta:
            print(f"  [skip] Not found on TMDB: {title}")
            continue

        updates = {}
        if get_prop_value_empty(page, mc["genre"]) and meta["genres"]:
            updates[mc["genre"]] = format_prop(m_schema, mc["genre"], meta["genres"])
        if get_prop_value_empty(page, mc["photo"]) and meta["poster"]:
            updates[mc["photo"]] = format_prop(m_schema, mc["photo"], meta["poster"])
        if get_prop_value_empty(page, mc["language"]) and meta["language"]:
            updates[mc["language"]] = format_prop(m_schema, mc["language"], meta["language"])
        if get_prop_value_empty(page, mc["imdb"]) and meta["score"]:
            updates[mc["imdb"]] = format_prop(m_schema, mc["imdb"], meta["score"])
        if get_prop_value_empty(page, mc["total_eps"]) and meta["total_eps"]:
            updates[mc["total_eps"]] = format_prop(m_schema, mc["total_eps"], meta["total_eps"])
        if get_prop_value_empty(page, mc["director"]) and meta["directors"]:
            dir_ids = [upsert_creator(p["name"], "Director", p["photo"]) for p in meta["directors"]]
            updates[mc["director"]] = format_prop(m_schema, mc["director"], dir_ids)
        if get_prop_value_empty(page, mc["cast"]) and meta["cast"]:
            cast_ids = [upsert_creator(p["name"], "Actor", p["photo"]) for p in meta["cast"]]
            updates[mc["cast"]] = format_prop(m_schema, mc["cast"], cast_ids)
        if get_prop_value_empty(page, mc["writer"]) and meta["writers"]:
            writer_val = (
                [upsert_creator(p["name"], "Writer", p["photo"]) for p in meta["writers"]]
                if m_schema.get(mc["writer"]) == "relation"
                else [p["name"] for p in meta["writers"]]
            )
            updates[mc["writer"]] = format_prop(m_schema, mc["writer"], writer_val)

        payload = {"properties": {k: v for k, v in updates.items() if v is not None}}
        if not page.get("cover") and meta["poster"]:
            payload["cover"] = {"type": "external", "external": {"url": meta["poster"]}}

        if payload["properties"] or "cover" in payload:
            requests.patch(
                f"https://api.notion.com/v1/pages/{page['id']}",
                headers=NOTION_HEADERS,
                json=payload,
            ).raise_for_status()
            print(f"  [updated] {title} ({list(payload['properties'].keys())})")
        else:
            print(f"  [ok] Already complete: {title}")
        time.sleep(0.2)

    if BOOKS_DB_ID:
        print("\n--- Backfilling Books ---")
        b_schema = get_db_schema(BOOKS_DB_ID)
        bc = COLS["books"]
        books = query_all_pages(BOOKS_DB_ID)
        for page in books:
            title = get_title_text(page, bc["title"])
            if not title:
                continue

            print(f"Checking book '{title}'...")
            meta = fetch_google_book(title)
            if not meta:
                print(f"  [skip] Not found on Google Books: {title}")
                continue

            updates = {}
            if get_prop_value_empty(page, bc["photo"]) and meta["cover"]:
                updates[bc["photo"]] = format_prop(b_schema, bc["photo"], meta["cover"])
            if get_prop_value_empty(page, bc["total_pages"]) and meta["pages"]:
                updates[bc["total_pages"]] = format_prop(b_schema, bc["total_pages"], meta["pages"])
            if get_prop_value_empty(page, bc["genre"]) and meta["genres"]:
                updates[bc["genre"]] = format_prop(b_schema, bc["genre"], meta["genres"])

            payload = {"properties": {k: v for k, v in updates.items() if v is not None}}
            if not page.get("cover") and meta["cover"]:
                payload["cover"] = {"type": "external", "external": {"url": meta["cover"]}}

            if payload["properties"] or "cover" in payload:
                requests.patch(
                    f"https://api.notion.com/v1/pages/{page['id']}",
                    headers=NOTION_HEADERS,
                    json=payload,
                ).raise_for_status()
                print(f"  [updated book] {title} ({list(payload['properties'].keys())})")
            else:
                print(f"  [ok] Already complete: {title}")
            time.sleep(0.5)

    print("\n--- Backfilling Empty Creators ---")
    c_schema = get_db_schema(CREATORS_DB_ID)
    cc = COLS["creators"]
    for entry in list(CREATOR_CACHE.values()):
        if not entry["photo_empty"] and entry["roles"]:
            continue
        person = fetch_tmdb_person(entry["name"])
        if not person:
            continue
        updates = {}
        if entry["photo_empty"] and person["photo"]:
            updates[cc["photo"]] = format_prop(c_schema, cc["photo"], person["photo"])
        if not entry["roles"] and person["role"]:
            updates[cc["role"]] = format_prop(c_schema, cc["role"], [person["role"]])
        if updates:
            payload = {"properties": {k: v for k, v in updates.items() if v is not None}}
            if person["photo"]:
                payload["cover"] = {"type": "external", "external": {"url": person["photo"]}}
            requests.patch(
                f"https://api.notion.com/v1/pages/{entry['id']}",
                headers=NOTION_HEADERS,
                json=payload,
            ).raise_for_status()
            print(f"  [updated creator] {entry['name']}")
        time.sleep(0.15)

    print("\nBackfill complete.")


if __name__ == "__main__":
    check_env()
    if len(sys.argv) < 2:
        print("Usage:")
        print("  python add_media.py backfill")
        print('  python add_media.py movie "Dune: Part Two" cinema')
        print('  python add_media.py drama "The Glory" netflix')
        print('  python add_media.py show "Running Man" iyifan')
        print('  python add_media.py book "Atomic Habits" kindle')
        sys.exit(0)

    cmd = sys.argv[1].lower()
    if cmd == "backfill":
        backfill()
    elif cmd == "book" and len(sys.argv) >= 3:
        fmt = sys.argv[3] if len(sys.argv) >= 4 else "kindle"
        add_book(sys.argv[2], fmt)
    elif cmd in TYPE_MAP and len(sys.argv) >= 3:
        plat = sys.argv[3] if len(sys.argv) >= 4 else "other"
        add_movie_or_show(cmd, sys.argv[2], plat)
    else:
        print(f"Unknown command or missing title: {sys.argv[1:]}")