import csv
import os
import sqlite3
import time
from datetime import datetime, timezone
import requests

USER = "5hoshanah"
ENDPOINT = "https://libre.fm/2.0/"
DB_PATH = "scrobbles_2027.db"
BACKUP_DIR = "backups"


def init_db(path=DB_PATH):
    conn = sqlite3.connect(path)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS scrobbles (
            uts INTEGER NOT NULL,
            artist TEXT NOT NULL,
            album TEXT,
            track TEXT NOT NULL,
            PRIMARY KEY (uts, artist, track)
        )
    """)
    return conn


def get_last_uts(conn):
    row = conn.execute("SELECT MAX(uts) FROM scrobbles").fetchone()
    return (row[0] + 1) if row and row[0] else 0


def sync(conn):
    from_uts = get_last_uts(conn)
    page, total_pages = 1, 1
    headers = {"User-Agent": f"WrappedTracker/1.0 ({USER})"}

    while page <= total_pages:
        r = requests.get(ENDPOINT, headers=headers, params={
            "method": "user.getrecenttracks",
            "user": USER,
            "api_key": "librefm",
            "format": "json",
            "from": from_uts,
            "limit": 200,
            "page": page,
        }, timeout=30)
        r.raise_for_status()
        payload = r.json()
        if "recenttracks" not in payload:
            break

        data = payload["recenttracks"]
        tracks = data.get("track", [])
        if not tracks:
            break
        if isinstance(tracks, dict):
            tracks = [tracks]

        total_pages = int(data.get("@attr", {}).get("totalPages", 1))
        for item in tracks:
            if item.get("@attr", {}).get("nowplaying") == "true":
                continue
            uts = int(item["date"]["uts"])
            artist = item["artist"]["#text"]
            album = item.get("album", {}).get("#text", "")
            track = item["name"]
            conn.execute(
                "INSERT OR IGNORE INTO scrobbles VALUES (?, ?, ?, ?)",
                (uts, artist, album, track),
            )
        conn.commit()
        page += 1
        time.sleep(0.25)


def backup_monthly_csv(conn, backup_dir=BACKUP_DIR):
    now_utc = datetime.now(timezone.utc)
    month_tag = now_utc.strftime("%Y-%m")
    os.makedirs(backup_dir, exist_ok=True)
    csv_path = os.path.join(backup_dir, f"scrobbles_backup_{month_tag}.csv")

    if os.path.exists(csv_path):
        return None

    rows = conn.execute(
        "SELECT uts, artist, album, track FROM scrobbles ORDER BY uts ASC"
    ).fetchall()

    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["uts", "played_at_utc", "artist", "album", "track"])
        for uts, artist, album, track in rows:
            played_at_utc = datetime.fromtimestamp(uts, tz=timezone.utc).isoformat()
            writer.writerow([uts, played_at_utc, artist, album, track])

    return csv_path

if __name__ == "__main__":
    started = datetime.now(timezone.utc).isoformat()
    try:
        conn = init_db()
        sync(conn)
        total = conn.execute("SELECT COUNT(*) FROM scrobbles").fetchone()[0]
        print(f"[{started}] OK total={total}")

        created_backup = backup_monthly_csv(conn)
        if created_backup:
            print(f"[{started}] BACKUP created={created_backup}")
    except Exception as exc:
        print(f"[{started}] ERROR {type(exc).__name__}: {exc}")
        raise