import argparse
import hashlib
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

USER_AGENT = "wrapped_2027/1.0 (local-archive@example.com)"
MB_SEARCH_URL = "https://musicbrainz.org/ws/2/release/"
CAA_FRONT_URL = "https://coverartarchive.org/release/{mbid}/front-250"
CACHE_DIR = Path("art_cache")
MANIFEST_PATH = CACHE_DIR / "manifest.json"
REQUEST_DELAY_SECONDS = 1.5


def cache_key(artist: str, album: str) -> str:
    raw = f"{artist.strip().lower()}|||{album.strip().lower()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def fetch_json(url: str, timeout: int = 15, retries: int = 4) -> dict:
    delay = 2.0
    for attempt in range(retries + 1):
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 503) and attempt < retries:
                retry_after = exc.headers.get("Retry-After") if exc.headers else None
                wait = float(retry_after) if retry_after and retry_after.isdigit() else delay
                time.sleep(wait)
                delay *= 2
                continue
            raise


def fetch_bytes(url: str, timeout: int = 20) -> tuple[bytes, str]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "image/jpeg,image/png,image/*",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        content_type = (resp.headers.get("Content-Type") or "").lower()
        return resp.read(), content_type


def ext_from_content_type(content_type: str, url: str) -> str:
    if "png" in content_type or url.lower().endswith(".png"):
        return ".png"
    if "webp" in content_type or url.lower().endswith(".webp"):
        return ".webp"
    return ".jpg"

def artist_key(artist: str) -> str:
    return hashlib.sha256(artist.strip().lower().encode("utf-8")).hexdigest()[:16]

ARTIST_CACHE_DIR = CACHE_DIR / "artists"
ARTIST_MANIFEST_PATH = ARTIST_CACHE_DIR / "manifest.json"

def search_deezer_artist_photo(artist: str) -> str | None:
    params = urllib.parse.urlencode({"q": artist, "limit": "3"})
    data = fetch_json(f"https://api.deezer.com/search/artist?{params}")
    results = data.get("data") or []
    target = artist.strip().lower()
    for res in results:
        if (res.get("name") or "").strip().lower() == target:
            return res.get("picture_medium") or res.get("picture_big")
    if results:
        return results[0].get("picture_medium") or results[0].get("picture_big")
    return None


def download_artist_photo(key: str, artist: str) -> str | None:
    ARTIST_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    try:
        url = search_deezer_artist_photo(artist)
        if not url:
            return None
        payload, content_type = fetch_bytes(url)
        if not payload:
            return None
        ext = ext_from_content_type(content_type, url)
        rel_path = ARTIST_CACHE_DIR / f"{key}{ext}"
        rel_path.write_bytes(payload)
        return rel_path.as_posix()
    except (urllib.error.HTTPError, urllib.error.URLError):
        return None

def search_itunes_artist_cover(artist: str) -> str | None:
    params = urllib.parse.urlencode({"term": artist, "entity": "album", "limit": "5"})
    data = fetch_json(f"https://itunes.apple.com/search?{params}")
    for res in data.get("results") or []:
        if (res.get("artistName") or "").strip().lower() == artist.strip().lower():
            art_url = res.get("artworkUrl100")
            if art_url:
                return art_url.replace("100x100bb", "300x300bb")
    return None

def search_release_mbid(artist: str, album: str) -> str | None:
    clean_album = re.sub(
        r"\s*\((?:EP|Single|Deluxe|Remaster(?:ed)?|Live).*?\)",
        "",
        album,
        flags=re.I,
    ).strip()
    query = f'artist:"{artist}" AND release:"{clean_album or album}"'
    params = urllib.parse.urlencode({"query": query, "fmt": "json", "limit": "3"})
    data = fetch_json(f"{MB_SEARCH_URL}?{params}")
    releases = data.get("releases") or []
    if not releases:
        return None
    return releases[0].get("id")


def search_itunes_cover(artist: str, album: str) -> str | None:
    term = f"{artist} {album}"
    params = urllib.parse.urlencode(
        {"term": term, "entity": "album", "limit": "3"}
    )
    data = fetch_json(f"https://itunes.apple.com/search?{params}")
    results = data.get("results") or []
    for res in results:
        art_url = res.get("artworkUrl100")
        if art_url:
            return art_url.replace("100x100bb", "600x600bb")
    return None


def download_cover(key: str, artist: str, album: str) -> str | None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    url = None

    # 1. Try MusicBrainz + Cover Art Archive first
    try:
        mbid = search_release_mbid(artist, album)
        if mbid:
            url = CAA_FRONT_URL.format(mbid=urllib.parse.quote(mbid))
    except (urllib.error.HTTPError, urllib.error.URLError):
        url = None
    finally:
        time.sleep(REQUEST_DELAY_SECONDS)

    if url:
        try:
            payload, content_type = fetch_bytes(url)
            if payload:
                ext = ext_from_content_type(content_type, url)
                rel_path = Path("art_cache") / f"{key}{ext}"
                rel_path.write_bytes(payload)
                return rel_path.as_posix()
        except (urllib.error.HTTPError, urllib.error.URLError):
            pass

    # 2. Fallback to iTunes Search API
    try:
        itunes_url = search_itunes_cover(artist, album)
        if itunes_url:
            payload, content_type = fetch_bytes(itunes_url)
            if payload:
                ext = ext_from_content_type(content_type, itunes_url)
                rel_path = Path("art_cache") / f"{key}{ext}"
                rel_path.write_bytes(payload)
                return rel_path.as_posix()
    except (urllib.error.HTTPError, urllib.error.URLError):
        return None

    return None


def load_manifest() -> dict:
    if MANIFEST_PATH.exists():
        try:
            return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return {}
    return {}


def save_manifest(manifest: dict) -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Cache album cover art locally and attach paths to summary JSON."
    )
    parser.add_argument(
        "--summary",
        default="summary.json",
        help="Input/output summary JSON path.",
    )
    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Re-query misses instead of keeping cached null results.",
    )
    args = parser.parse_args()

    summary_path = Path(args.summary)
    data = json.loads(summary_path.read_text(encoding="utf-8"))
    manifest = load_manifest()

    pairs: list[tuple[str, str]] = []
    for key_name in ("top_albums", "top_tracks"):
        for item in data.get(key_name, []):
            artist = (item.get("artist") or "").strip()
            album = (item.get("album") or "").strip()
            if artist and album and album != "(No Album)":
                pairs.append((artist, album))

    seen = set()
    for artist, album in pairs:
        key = cache_key(artist, album)
        if key in seen:
            continue
        seen.add(key)

        existing = manifest.get(key)
        if existing and existing.get("path") and Path(existing["path"]).exists():
            continue
        if existing and existing.get("checked") and not args.refresh:
            continue

        print(f"Fetching art: {artist} - {album}")
        rel_path = download_cover(key, artist, album)
        manifest[key] = {
            "artist": artist,
            "album": album,
            "path": rel_path,
            "checked": True,
        }
        save_manifest(manifest)

    def attach_art(items: list[dict]) -> None:
        for item in items:
            artist = (item.get("artist") or "").strip()
            album = (item.get("album") or "").strip()
            key = cache_key(artist, album)
            entry = manifest.get(key)
            path = entry.get("path") if entry else None
            item["art"] = path if (path and Path(path).exists()) else None

    attach_art(data.get("top_albums", []))
    attach_art(data.get("top_tracks", []))

    album_art_by_artist = {}
    for item in data.get("top_albums", []):
        a = (item.get("artist") or "").strip().lower()
        if item.get("art") and a not in album_art_by_artist:
            album_art_by_artist[a] = item["art"]

    artist_manifest = (
        json.loads(ARTIST_MANIFEST_PATH.read_text(encoding="utf-8"))
        if ARTIST_MANIFEST_PATH.exists()
        else {}
    )

    for item in data.get("top_artists", []):
        a = (item.get("artist") or "").strip()
        if not a:
            continue
        akey = artist_key(a)
        existing = artist_manifest.get(akey)
        if existing and existing.get("path") and Path(existing["path"]).exists():
            item["art"] = existing["path"]
            continue
        if existing and existing.get("checked") and not args.refresh:
            item["art"] = album_art_by_artist.get(a.lower())
            continue

        print(f"Fetching artist photo: {a}")
        rel_path = download_artist_photo(akey, a)
        artist_manifest[akey] = {
            "artist": a,
            "path": rel_path,
            "checked": True,
        }
        ARTIST_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        ARTIST_MANIFEST_PATH.write_text(
            json.dumps(artist_manifest, indent=2) + "\n", encoding="utf-8"
        )
        item["art"] = rel_path or album_art_by_artist.get(a.lower())

    artist_art_by_lower = {
        (item.get("artist") or "").strip().lower(): item["art"]
        for item in data.get("top_artists", [])
        if item.get("artist") and item.get("art")
    }

    for t in data.get("top_tracks", []):
        if t.get("art") and Path(t["art"]).exists():
            continue
        a = (t.get("artist") or "").strip().lower()
        t["art"] = album_art_by_artist.get(a) or artist_art_by_lower.get(a)
    summary_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(f"Updated {summary_path} with cached art paths.")


if __name__ == "__main__":
    main()
