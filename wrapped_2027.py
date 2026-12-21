import argparse
import json
import sqlite3
from pathlib import Path
import pandas as pd

DEFAULT_DB_PATH = "scrobbles_2027.db"
DEFAULT_TZ = "America/Los_Angeles"
DEFAULT_YEAR = 2027
DEFAULT_TOP_N = 10


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Summarize scrobbles from SQLite into a Wrapped-style report."
    )
    parser.add_argument(
        "--year",
        type=int,
        default=DEFAULT_YEAR,
        help=f"Calendar year to filter in local time (default: {DEFAULT_YEAR}).",
    )
    parser.add_argument(
        "--db",
        default=DEFAULT_DB_PATH,
        help=f"Path to SQLite database (default: {DEFAULT_DB_PATH}).",
    )
    parser.add_argument(
        "--tz",
        default=DEFAULT_TZ,
        help=f"IANA timezone for year boundaries (default: {DEFAULT_TZ}).",
    )
    parser.add_argument(
        "--top",
        type=int,
        default=DEFAULT_TOP_N,
        help=f"Number of top items per leaderboard (default: {DEFAULT_TOP_N}).",
    )
    parser.add_argument(
        "--json-out",
        default=None,
        help="Optional output JSON path (default: summary_<year>.json).",
    )
    return parser.parse_args()


def load_year_scrobbles(
    db_path: str = DEFAULT_DB_PATH,
    year: int = DEFAULT_YEAR,
    tz: str = DEFAULT_TZ,
) -> pd.DataFrame:
    with sqlite3.connect(db_path) as conn:
        df = pd.read_sql_query(
            "SELECT uts, artist, album, track FROM scrobbles",
            conn,
        )

    if df.empty:
        return df

    dt_local = (
        pd.to_datetime(df["uts"].astype("int64"), unit="s", utc=True)
        .dt.tz_convert(tz)
    )
    df["played_at"] = dt_local
    df["album"] = df["album"].fillna("").replace("", "(No Album)")

    start = pd.Timestamp(f"{year}-01-01 00:00:00", tz=tz)
    end = pd.Timestamp(f"{year + 1}-01-01 00:00:00", tz=tz)
    df_year = df[(df["played_at"] >= start) & (df["played_at"] < end)].copy()
    df_year["local_date"] = df_year["played_at"].dt.date
    df_year["hour"] = df_year["played_at"].dt.hour
    df_year["month"] = df_year["played_at"].dt.tz_localize(None).dt.to_period("M")
    return df_year


def top_records(df: pd.DataFrame, cols: list[str], n: int) -> list[dict]:
    if df.empty:
        return []
    counts = (
        df.groupby(cols, dropna=False)
        .size()
        .reset_index(name="plays")
        .sort_values(["plays"] + cols, ascending=[False] + [True] * len(cols))
        .head(n)
    )
    return counts.to_dict(orient="records")


def compute_longest_streak(df_year: pd.DataFrame) -> dict:
    if df_year.empty:
        return {"days": 0, "start": None, "end": None}

    unique_days = sorted(df_year["local_date"].unique())
    best_len = 1
    best_start = unique_days[0]
    best_end = unique_days[0]

    cur_len = 1
    cur_start = unique_days[0]
    prev = unique_days[0]

    for day in unique_days[1:]:
        if (day - prev).days == 1:
            cur_len += 1
        else:
            cur_len = 1
            cur_start = day
        if cur_len > best_len or (cur_len == best_len and day > best_end):
            best_len = cur_len
            best_start = cur_start
            best_end = day
        prev = day

    return {
        "days": int(best_len),
        "start": best_start.isoformat(),
        "end": best_end.isoformat(),
    }


def compute_biggest_day(df_year: pd.DataFrame) -> dict | None:
    if df_year.empty:
        return None

    day_counts = (
        df_year.groupby("local_date")
        .size()
        .reset_index(name="plays")
        .sort_values(["plays", "local_date"], ascending=[False, False])
    )
    top_row = day_counts.iloc[0]
    day_val = top_row["local_date"]

    day_artists = (
        df_year[df_year["local_date"] == day_val]
        .groupby("artist")
        .size()
        .reset_index(name="plays")
        .sort_values(["plays", "artist"], ascending=[False, True])
    )
    top_artist_row = day_artists.iloc[0]

    return {
        "date": day_val.isoformat(),
        "plays": int(top_row["plays"]),
        "top_artist": str(top_artist_row["artist"]),
    }


def compute_hourly_metrics(df_year: pd.DataFrame) -> tuple[dict | None, list[dict]]:
    hours = list(range(24))
    if df_year.empty:
        return None, [{"hour": h, "label": f"{h:02d}:00", "plays": 0} for h in hours]

    counts = (
        df_year.groupby("hour")
        .size()
        .reindex(hours, fill_value=0)
    )
    hourly_counts = [
        {"hour": int(h), "label": f"{h:02d}:00", "plays": int(counts.loc[h])}
        for h in hours
    ]
    peak_h = max(hours, key=lambda h: (int(counts.loc[h]), -h))
    peak_hour = {
        "hour": int(peak_h),
        "label": f"{peak_h:02d}:00",
        "plays": int(counts.loc[peak_h]),
    }
    return peak_hour, hourly_counts


def compute_monthly_top_artists(df_year: pd.DataFrame, year: int) -> list[dict]:
    months = pd.period_range(f"{year}-01", f"{year}-12", freq="M")
    results = []
    for period in months:
        m_str = str(period)
        sub = df_year[df_year["month"] == period] if not df_year.empty else df_year
        if sub.empty:
            results.append(
                {
                    "month": m_str,
                    "artist": None,
                    "plays": 0,
                    "total_plays": 0,
                }
            )
            continue

        ranked = (
            sub.groupby("artist")
            .size()
            .reset_index(name="plays")
            .sort_values(["plays", "artist"], ascending=[False, True])
        )
        winner = ranked.iloc[0]
        results.append(
            {
                "month": m_str,
                "artist": str(winner["artist"]),
                "plays": int(winner["plays"]),
                "total_plays": int(len(sub)),
            }
        )
    return results


def print_top_table(records: list[dict], cols: list[str], title: str, year: int) -> None:
    print(f"\n=== {title} ===")
    if not records:
        print(f"No scrobbles in {year} yet.")
        return
    print(pd.DataFrame(records)[cols + ["plays"]].to_string(index=False))

def build_calendar_heatmap(df_year: pd.DataFrame, year: int):
    # check if empty & build calendar index for the year
    if df_year.empty:
        return { "year" : year, "max_plays" : 0, "days" : []}
    calendar_index = pd.date_range(f"{year}-01-01", f"{year}-12-31", freq="D")

    # count plays per day
    day_counts = (
        df_year.groupby("local_date")
        .size()
        .reindex(calendar_index.date, fill_value = 0)
    )
    # find top artist per day
    top_artist_df = (
        df_year.groupby(["local_date", "artist"])
        .size()
        .reset_index(name="plays")
        .sort_values("plays", ascending=False)
        .drop_duplicates(subset="local_date", keep="first")
    )
    top_artist_per_day = dict(zip(top_artist_df["local_date"], top_artist_df["artist"]))

    # build the output list
    days = []
    for date, plays in day_counts.items():
        days.append({
            "date" : str(date),
            "plays" : int(plays),
            "top_artist" : top_artist_per_day.get(date, None)
        })
    return { "year" : year, "max_plays" : int(day_counts.max()), "days" : days}

def build_dow_hour_heatmap(df_year: pd.DataFrame):
    dow_labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    if df_year.empty:
        return {
            "dow_labels": dow_labels,
            "max_plays": 0,
            "matrix": [[0 for _ in range(24)] for _ in range(7)],
        }

    dow = df_year["played_at"].dt.dayofweek

    table = (
        df_year.groupby([dow, "hour"])
        .size()
        .unstack(fill_value=0)
        .reindex(index=range(7), columns=range(24), fill_value=0)
    )

    matrix = table.astype(int).values.tolist()
    max_plays = int(table.values.max())

    return {
        "dow_labels": dow_labels,
        "max_plays": max_plays,
        "matrix": matrix,
    }

def build_summary(df_year: pd.DataFrame, year: int, tz: str, top_n: int) -> dict:
    all_months = pd.period_range(f"{year}-01", f"{year}-12", freq="M")
    if df_year.empty:
        monthly_series = pd.Series(0, index=all_months, name="plays")
        unique_artists = 0
        unique_tracks = 0
        unique_albums = 0
    else:
        monthly_series = (
            df_year.groupby("month")
            .size()
            .reindex(all_months, fill_value=0)
            .rename("plays")
        )
        unique_artists = int(df_year["artist"].nunique())
        unique_tracks = int(df_year.groupby(["artist", "track"]).ngroups)
        unique_albums = int(df_year.groupby(["artist", "album"]).ngroups)

    peak_hour, hourly_counts = compute_hourly_metrics(df_year)

    return {
        "year": year,
        "timezone": tz,
        "total_scrobbles": int(len(df_year)),
        "unique_artists": unique_artists,
        "unique_tracks": unique_tracks,
        "unique_albums": unique_albums,
        "longest_streak": compute_longest_streak(df_year),
        "biggest_day": compute_biggest_day(df_year),
        "peak_hour": peak_hour,
        "hourly_counts": hourly_counts,
        "top_artists": top_records(df_year, ["artist"], top_n),
        "top_tracks": top_records(df_year, ["artist", "track"], top_n),
        "top_albums": top_records(df_year, ["artist", "album"], top_n),
        "monthly_counts": [
            {"month": str(period), "plays": int(plays)}
            for period, plays in monthly_series.items()
        ],
        "monthly_top_artists": compute_monthly_top_artists(df_year, year),
        "top_100_tracks": build_top_100_tracks(df_year),
        "calendar_heatmap": build_calendar_heatmap(df_year, year),
        "dow_hour_heatmap": build_dow_hour_heatmap(df_year),
    }

def build_top_100_tracks(df_year: pd.DataFrame) -> list[dict]:
    if df_year.empty:
        return []
    total = len(df_year)
    grouped = (
        df_year.groupby(["artist", "track"], as_index=False)
        .agg(
            plays=("uts", "count"),
            last_uts=("uts", "max"),
            peak_day=("local_date", lambda s: s.value_counts().index[0]),
            peak_day_plays=("local_date", lambda s: int(s.value_counts().iloc[0])),
        )
        .sort_values(["plays", "last_uts"], ascending=[False, False])
        .head(100)
    )
    out = []
    for _, row in grouped.iterrows():
        plays = int(row["plays"])
        share = round((plays / total) * 100, 1)
        if int(row["peak_day_plays"]) >= 2:
            note = f"{plays} {'play' if plays == 1 else 'plays'} · peak {row['peak_day']} ({int(row['peak_day_plays'])}x)"
        else:
            note = f"{plays} {'play' if plays == 1 else 'plays'} · {share}% of year"
        out.append({
            "artist": row["artist"],
            "track": row["track"],
            "plays": plays,
            "note": note,
        })
    return out

def main() -> None:
    args = parse_args()
    df_year = load_year_scrobbles(db_path=args.db, year=args.year, tz=args.tz)

    print(f"{args.year} scrobbles ({args.tz}): {len(df_year)}")
    if df_year.empty:
        print(
            f"Tip: no rows matched {args.year}. "
            f"Try --year 2026 to preview your test rows."
        )

    summary = build_summary(df_year, args.year, args.tz, args.top)

    streak = summary["longest_streak"]
    print(f"Longest streak: {streak['days']} day(s) ({streak['start']} -> {streak['end']})")

    biggest = summary["biggest_day"]
    if biggest:
        print(
            f"Biggest day: {biggest['date']} ({biggest['plays']} plays, "
            f"top artist: {biggest['top_artist']})"
        )

    peak = summary["peak_hour"]
    if peak:
        print(f"Peak hour: {peak['label']} ({peak['plays']} plays)")

    print_top_table(summary["top_artists"], ["artist"], f"Top {args.top} Artists", args.year)
    print_top_table(
        summary["top_tracks"], ["artist", "track"], f"Top {args.top} Tracks", args.year
    )
    print_top_table(
        summary["top_albums"], ["artist", "album"], f"Top {args.top} Albums", args.year
    )

    print(f"\n=== Monthly Counts ({args.year}) ===")
    print(
        pd.DataFrame(summary["monthly_counts"])
        .set_index("month")["plays"]
        .to_string()
    )

    print(f"\n=== Monthly #1 Artists ({args.year}) ===")
    active_months = [m for m in summary["monthly_top_artists"] if m["artist"]]
    if active_months:
        print(
            pd.DataFrame(active_months)[["month", "artist", "plays", "total_plays"]]
            .to_string(index=False)
        )
    else:
        print("No monthly #1 artists yet.")

    out_path = Path(args.json_out or f"summary_{args.year}.json")
    out_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"\nWrote JSON summary to {out_path}")


if __name__ == "__main__":
    main()
