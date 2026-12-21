const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderThumb(item, title, extraClass = "") {
  const initials = (title || "?")
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0] || "")
    .join("")
    .toUpperCase() || "♪";
  const cls = extraClass ? `rank-thumb ${extraClass}` : "rank-thumb";
  const fallback = `<div class="${cls} fallback">${escapeHtml(initials)}</div>`;
  if (!item.art) return fallback;
  return `
    <img
      class="${cls}"
      src="${escapeHtml(item.art)}"
      alt="${escapeHtml(title)} cover"
      onerror="this.replaceWith(Object.assign(document.createElement('div'), {className:'${cls} fallback', textContent:'${escapeHtml(initials)}'}))"
    />
  `;
}

function renderRanked(containerId, items, titleFn, subFn) {
  const el = document.getElementById(containerId);
  const shown = (items || []).slice(0, 6);
  if (!shown.length) {
    el.innerHTML = '<p class="subtitle">No scrobbles recorded yet.</p>';
    return;
  }
  const maxPlays = Math.max(...shown.map(i => i.plays), 1);
  const thumbClass = containerId === "artistsList" ? "artist" : "";

  el.innerHTML = shown.map((item, idx) => {
    const title = titleFn(item);
    const pct = Math.max(6, Math.round((item.plays / maxPlays) * 100));
    const sub = subFn ? subFn(item) : "";
    return `
      <div class="rank-row">
        <div class="bar-bg" style="width:${pct}%"></div>
        <div class="rank-num">${idx + 1}</div>
        ${renderThumb(item, title, thumbClass)}
        <div class="rank-main">
          <div class="rank-title">${escapeHtml(title)}</div>
          ${sub ? `<div class="rank-sub">${escapeHtml(sub)}</div>` : ""}
          <div class="rank-plays">${item.plays} ${item.plays === 1 ? "play" : "plays"}</div>
        </div>
      </div>
    `;
  }).join("");
}

function renderHabits(data) {
  const streak = data.longest_streak || { days: 0, start: null, end: null };
  const biggest = data.biggest_day || null;
  const peak = data.peak_hour || null;

  const streakRange = streak.start && streak.end
    ? (streak.start === streak.end ? streak.start : `${streak.start} → ${streak.end}`)
    : "No streak yet";

  const biggestVal = biggest ? `${biggest.plays} ${biggest.plays === 1 ? "play" : "plays"}` : "—";
  const biggestSub = biggest ? `${biggest.date} • Top: ${biggest.top_artist}` : "No data yet";

  const peakVal = peak ? peak.label : "—";
  const peakSub = peak ? `${peak.plays} ${peak.plays === 1 ? "play" : "plays"} at this hour` : "No data yet";

  document.getElementById("habitsGrid").innerHTML = `
    <div class="stat-box">
      <div class="stat-value">${streak.days} ${streak.days === 1 ? "day" : "days"}</div>
      <div class="stat-label">Longest Streak</div>
      <div class="stat-sub">${escapeHtml(streakRange)}</div>
    </div>
    <div class="stat-box">
      <div class="stat-value">${escapeHtml(biggestVal)}</div>
      <div class="stat-label">Biggest Day</div>
      <div class="stat-sub">${escapeHtml(biggestSub)}</div>
    </div>
    <div class="stat-box">
      <div class="stat-value">${escapeHtml(peakVal)}</div>
      <div class="stat-label">Peak Hour</div>
      <div class="stat-sub">${escapeHtml(peakSub)}</div>
    </div>
  `;

  const hours = data.hourly_counts || Array.from({ length: 24 }, (_, h) => ({
    hour: h,
    label: `${String(h).padStart(2, "0")}:00`,
    plays: 0,
  }));
  const maxH = Math.max(...hours.map(h => h.plays), 1);
  const peakHourNum = peak ? peak.hour : -1;

  document.getElementById("hourChart").innerHTML = hours.map((h) => {
    const heightPct = h.plays === 0 ? 4 : Math.max(12, Math.round((h.plays / maxH) * 92));
    const showLabel = h.hour % 6 === 0 ? String(h.hour).padStart(2, "0") : "";
    const barClass = h.plays === 0 ? "zero" : (h.hour === peakHourNum ? "peak" : "");
    return `
      <div class="hour-col" title="${h.label}: ${h.plays} ${h.plays === 1 ? "play" : "plays"}">
        <div class="hour-bar ${barClass}" style="height:${heightPct}%"></div>
        <div class="hour-lbl">${showLabel}</div>
      </div>
    `;
  }).join("");
}

const DEFAULT_CALENDAR_READOUT = "Hover or focus a square to inspect that day.";
const DEFAULT_DOW_HOUR_READOUT = "Hover or focus a cell to inspect that hour.";

function setHeatmapReadout(id, message) {
  const el = document.getElementById(id);
  if (el) el.textContent = message;
}

function bindHeatmapReadout(container, readoutId, defaultText) {
  if (!container || container.dataset.readoutBound === "1") return;
  container.dataset.readoutBound = "1";

  const setText = (msg) => {
    const el = document.getElementById(readoutId);
    if (el) el.textContent = msg;
  };

  container.addEventListener("pointerover", (e) => {
    const cell = e.target.closest(".hm-cell");
    if (!cell) return;
    setText(cell.dataset.readout || defaultText);
  });

  container.addEventListener("focusin", (e) => {
    const cell = e.target.closest(".hm-cell");
    if (!cell) return;
    setText(cell.dataset.readout || defaultText);
  });

  container.addEventListener("pointerleave", () => setText(defaultText));
  container.addEventListener("focusout", (e) => {
    if (!container.contains(e.relatedTarget)) setText(defaultText);
  });
}

function intensityLevel(plays, maxPlays) {
  if (!plays || plays <= 0 || !maxPlays || maxPlays <= 0) return 0;
  const ratio = plays / maxPlays;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.8) return 3;
  return 4;
}

function renderCalendarHeatmap(data) {
  const container = document.getElementById("calendarHeatmap");
  if (!container) return;

  const hm = data.calendar_heatmap;
  if (!data.total_scrobbles || !hm || !Array.isArray(hm.days) || !hm.days.length) {
    container.innerHTML = `<div class="empty-state">No calendar heatmap data in this summary.</div>`;
    return;
  }

  const labelsEl = document.getElementById("calendarMonthLabels");
  if (labelsEl) {
    const seenMonths = new Set();
    const spans = [];
    let lastCol = -2;

    hm.days.forEach((d, idx) => {
      if (!d.date) return;
      const [yearStr, monthStr] = d.date.split("-");
      const monthIdx = Number(monthStr) - 1;
      const key = `${yearStr}-${monthStr}`;
      if (monthIdx < 0 || monthIdx > 11 || seenMonths.has(key)) return;

      seenMonths.add(key);
      // Approximate 7-day column index (1-based for CSS grid-column)
      const col = Math.min(53, Math.floor(idx / 7) + 1);
      if (col - lastCol >= 2) {
        spans.push(`<span style="grid-column:${col}">${MONTH_LABELS[monthIdx]}</span>`);
        lastCol = col;
      }
    });

    labelsEl.innerHTML = spans.join("");
  }

  const maxPlays = hm.max_plays || Math.max(...hm.days.map(d => d.plays || 0), 0);

  container.innerHTML = hm.days.map((d) => {
    const plays = d.plays ?? 0;
    const level = intensityLevel(plays, maxPlays);
    const artistPart = d.top_artist ? ` · top: ${d.top_artist}` : "";
    const readout = `${d.date}: ${plays} ${plays === 1 ? "play" : "plays"}${artistPart}`;

    return `
      <button
        type="button"
        class="hm-cell"
        tabindex="0"
        data-level="${level}"
        data-date="${escapeHtml(d.date || "")}"
        data-plays="${plays}"
        data-readout="${escapeHtml(readout)}"
        aria-label="${escapeHtml(readout)}"
      ></button>
    `;
  }).join("");

  bindHeatmapReadout(container, "calendarReadout", DEFAULT_CALENDAR_READOUT);
}

function renderDowHourHeatmap(data) {
  const container = document.getElementById("dowHourHeatmap");
  if (!container) return;

  const hm = data.dow_hour_heatmap;
  if (!data.total_scrobbles || !hm || !Array.isArray(hm.matrix) || !hm.matrix.length) {
    container.innerHTML = `<div class="empty-state">No day × hour heatmap data in this summary.</div>`;
    return;
  }

  const labels = hm.dow_labels || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const maxPlays = hm.max_plays || Math.max(...hm.matrix.flat(), 0);
  const rows = [];

  hm.matrix.forEach((hours, dowIdx) => {
    const dayLabel = labels[dowIdx] || `Day ${dowIdx}`;
    rows.push(`<div class="dow-label">${escapeHtml(dayLabel)}</div>`);

    (hours || []).forEach((plays, hourIdx) => {
      const count = plays ?? 0;
      const level = intensityLevel(count, maxPlays);
      const readout = `${dayLabel} ${String(hourIdx).padStart(2, "0")}:00 — ${count} ${count === 1 ? "play" : "plays"}`;

      rows.push(`
        <button
          type="button"
          class="hm-cell"
          tabindex="0"
          data-level="${level}"
          data-dow="${dowIdx}"
          data-hour="${hourIdx}"
          data-plays="${count}"
          data-readout="${escapeHtml(readout)}"
          aria-label="${escapeHtml(readout)}"
        ></button>
      `);
    });
  });

  container.innerHTML = rows.join("");
  bindHeatmapReadout(container, "dowHourReadout", DEFAULT_DOW_HOUR_READOUT);
}


function renderSummary(data) {
  window.latestSummary = data;
  const year = data.year || "Your";
  document.title = `${year} Wrapped`;
  document.getElementById("coverEyebrow").textContent = `${year} Listening Wrapped • ${data.timezone || ""}`;
  document.getElementById("coverTitle").textContent = `${year} in Music`;
  document.getElementById("coverSubtitle").textContent =
    `A snapshot of everything you spun across ${data.unique_artists || 0} artists and ${data.unique_tracks || 0} tracks.`;

  document.getElementById("overviewStats").innerHTML = [
    { val: data.total_scrobbles ?? 0, label: "Total Scrobbles" },
    { val: data.unique_artists ?? 0, label: "Unique Artists" },
    { val: data.unique_tracks ?? 0, label: "Unique Tracks" },
    { val: data.unique_albums ?? 0, label: "Unique Albums" },
  ].map(s => `
    <div class="stat-box">
      <div class="stat-value">${s.val.toLocaleString()}</div>
      <div class="stat-label">${s.label}</div>
    </div>
  `).join("");

  renderRanked("artistsList", data.top_artists, i => i.artist, null);
  renderRanked("tracksList", data.top_tracks, i => i.track, i => i.artist);
  renderRanked("albumsList", data.top_albums, i => i.album, i => i.artist);
  renderHabits(data);

  const months = data.monthly_counts || [];
  const maxM = Math.max(...months.map(m => m.plays), 1);
  const peak = months.reduce((best, cur) => (cur.plays > best.plays ? cur : best), { month: "", plays: 0 });
  if (peak.plays > 0) {
    const idx = parseInt(peak.month.split("-")[1], 10) - 1;
    document.getElementById("peakMonthSubtitle").textContent =
      `Your biggest month was ${MONTH_LABELS[idx] || peak.month} with ${peak.plays} ${peak.plays === 1 ? "scrobble" : "scrobbles"}.`;
  }

document.getElementById("monthChart").innerHTML = months.map((m, i) => {
    const label = MONTH_LABELS[i] || m.month;
    const heightPct = m.plays === 0 ? 3 : Math.max(10, Math.round((m.plays / maxM) * 78));
    return `
      <div class="month-col" title="${m.month}: ${m.plays} plays">
        <div class="month-val">${m.plays > 0 ? m.plays : ""}</div>
        <div class="month-bar ${m.plays === 0 ? "zero" : ""}" style="height:${heightPct}%"></div>
        <div class="month-lbl">${label}</div>
      </div>
    `;
  }).join("");

  setHeatmapReadout("calendarReadout", DEFAULT_CALENDAR_READOUT);
  setHeatmapReadout("dowHourReadout", DEFAULT_DOW_HOUR_READOUT);
  renderCalendarHeatmap(data);
  renderDowHourHeatmap(data);

  renderTop100(data);

  renderSharePreview(data);
  document.getElementById("loadStatus").textContent = "";
}

function renderTop100(data) {
  const container = document.getElementById("top100List");
  if (!container) return;

  const tracks = Array.isArray(data.top_100_tracks) && data.top_100_tracks.length
    ? data.top_100_tracks.slice(0, 100)
    : (data.top_tracks || []).slice(0, 100);

  const artByTrack = new Map(
    (data.top_tracks || [])
      .filter(t => t.art)
      .map(t => [`${(t.artist || "").toLowerCase()}::${(t.track || "").toLowerCase()}`, t.art])
  );
  const artByArtist = new Map(
    (data.top_artists || [])
      .filter(a => a.art)
      .map(a => [(a.artist || "").toLowerCase(), a.art])
  );

  if (!tracks.length) {
    container.innerHTML = `<div class="empty-state">No songs in this summary yet.</div>`;
    return;
  }

  container.innerHTML = tracks.map((item, idx) => {
    const artistKey = (item.artist || "").toLowerCase();
    const trackKey = `${artistKey}::${(item.track || "").toLowerCase()}`;
    const art = item.art || artByTrack.get(trackKey) || artByArtist.get(artistKey) || "";
    const note = item.note || `${item.plays ?? 0} ${item.plays === 1 ? "play" : "plays"}`;

    const thumbHtml = art
      ? `<img class="top100-thumb" src="${escapeHtml(art)}" alt="" loading="lazy" />`
      : `<div class="top100-thumb fallback" aria-hidden="true">♪</div>`;

    return `
      <div class="top100-row">
        <span class="top100-rank">${idx + 1}</span>
        ${thumbHtml}
        <div class="top100-meta">
          <div class="top100-title">${escapeHtml(item.track || "")}</div>
          <div class="top100-artist">${escapeHtml(item.artist || "")}</div>
        </div>
        <div class="top100-note" title="${escapeHtml(note)}">${escapeHtml(note)}</div>
      </div>
    `;
  }).join("");
}