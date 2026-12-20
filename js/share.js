const DECK_FONT = '"Arial Rounded MT Bold", "Arial Rounded MT", Arial, sans-serif';

let shareMode = "recap";

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSparkle(ctx, cx, cy, outerR, color = "rgba(253, 246, 240, 0.72)") {
  const innerR = outerR * 0.14;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function getGenresList(data) {
  if (Array.isArray(data.top_genres) && data.top_genres.length) {
    return data.top_genres.slice(0, 5).map(g => (typeof g === "string" ? g : g.genre));
  }
  const fallback = ["K-Pop", "Dance Pop", "Korean R&B", "Alternative R&B", "Hyperpop"];
  return (data.top_artists || []).slice(0, 5).map((a, i) => a.genre || fallback[i]);
}

function getMinutesLabel(data) {
  if (typeof data.minutes_listened === "number") return data.minutes_listened.toLocaleString();
  const est = Math.round(Number(data.total_scrobbles ?? 0) * 3.2);
  return `~${est.toLocaleString()}`;
}

function renderSharePreview(data) {
  const preview = document.getElementById("sharePreview");
  const artists = (data.top_artists || []).slice(0, 5);
  const tracks = (data.top_tracks || []).slice(0, 5);
  const genres = getGenresList(data);
  const topGenre = data.top_genre || genres[0] || "Pop";
  const minutes = getMinutesLabel(data);
  const year = data.year || "2027";

  if (shareMode === "genres") {
    preview.className = "share-preview mode-genres";
    preview.innerHTML = `
      <div class="genres-heading">My Top Genres</div>
      <div class="genre-rows">
        ${genres.map((g, i) => `
          <div class="genre-row">
            <span class="genre-num">${i + 1}</span>
            <span class="genre-name">${escapeHtml(g)}</span>
          </div>
        `).join("")}
      </div>
      <div class="recap-foot"><span>${escapeHtml(year)} WRAPPED ARCHIVE</span></div>
    `;
    return;
  }

  const heroSrc = artists[0]?.art || "";
  const heroHtml = heroSrc
    ? `<img class="recap-hero-img" src="${escapeHtml(heroSrc)}" alt="${escapeHtml(artists[0].artist)}" />`
    : `<div class="recap-hero-img rank-thumb fallback" style="width:78%;aspect-ratio:1/1;font-size:2rem;">♪</div>`;

  preview.className = "share-preview mode-recap";
  preview.innerHTML = `
    <div class="recap-hero-wrap">${heroHtml}</div>
    <div class="recap-body">
      <div class="recap-cols">
        <div>
          <div class="recap-col-title">Top Artists</div>
          ${artists.map((a, i) => `<div class="recap-row"><span>${i + 1}</span><span class="recap-label">${escapeHtml(a.artist)}</span></div>`).join("")}
        </div>
        <div>
          <div class="recap-col-title">Top Songs</div>
          ${tracks.map((t, i) => `<div class="recap-row"><span>${i + 1}</span><span class="recap-label">${escapeHtml(t.track)}</span></div>`).join("")}
        </div>
      </div>
      <div>
        <div class="recap-stats">
          <div><div class="recap-stat-lbl">Minutes Listened</div><div class="recap-stat-val">${escapeHtml(minutes)}</div></div>
          <div><div class="recap-stat-lbl">Top Genre</div><div class="recap-stat-val">${escapeHtml(topGenre)}</div></div>
        </div>
        <div class="recap-foot"><span>${escapeHtml(year)} WRAPPED ARCHIVE</span></div>
      </div>
    </div>
  `;
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawSwirlBanner(ctx, W, h, compact = false) {
  const grad = ctx.createLinearGradient(0, 0, W, h);
  grad.addColorStop(0, "#ff5ace");
  grad.addColorStop(0.35, "#8f9cf0");
  grad.addColorStop(0.7, "#6ee7b7");
  grad.addColorStop(1, "#863fa0");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, h);

  const mask = ctx.createLinearGradient(0, compact ? 0 : h * 0.45, 0, h);
  mask.addColorStop(0, compact ? "rgba(24,17,19,0)" : "rgba(26,18,22,0)");
  mask.addColorStop(1, "#181113");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, W, h);
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text || "");
  if (ctx.measureText(str).width <= maxWidth) return str;
  const ellipsis = "…";
  let trimmed = str;
  while (trimmed.length > 0 && ctx.measureText(trimmed + ellipsis).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed + ellipsis;
}

async function downloadSharePng(data, mode) {
  const exportStatus = document.getElementById("exportStatus");
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const year = data.year || "2027";

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  ctx.fillStyle = "#181113";
  ctx.fillRect(0, 0, W, H);

  if (mode === "genres") {
    drawSwirlBanner(ctx, W, 340, true);
    ctx.fillStyle = "#ff81f2";
    ctx.font = `italic 800 84px ${DECK_FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("My Top Genres", W / 2, 455);
    ctx.textAlign = "left";

    const genres = getGenresList(data);
    const startY = 585;
    const step = 215;
    ctx.strokeStyle = "rgba(253, 246, 240, 0.28)";
    ctx.lineWidth = 4;

    genres.forEach((g, i) => {
      const y = startY + i * step;
      ctx.beginPath();
      ctx.moveTo(84, y - 82);
      ctx.lineTo(W - 84, y - 82);
      ctx.stroke();

      ctx.fillStyle = "#8f9cf0";
      ctx.font = `700 46px ${DECK_FONT}`;
      ctx.fillText(String(i + 1), 104, y + 18);

      ctx.fillStyle = "#f8ffa4";
      ctx.font = `italic 800 76px ${DECK_FONT}`;
      ctx.fillText(truncateText(ctx, g, W - 260), 186, y + 22);
    });
    ctx.beginPath();
    ctx.moveTo(84, startY + genres.length * step - 82);
    ctx.lineTo(W - 84, startY + genres.length * step - 82);
    ctx.stroke();
  } else {
    drawSwirlBanner(ctx, W, 820, false);
    const artists = (data.top_artists || []).slice(0, 5);
    const tracks = (data.top_tracks || []).slice(0, 5);
    const heroImg = await loadImageSafe(artists[0]?.art);

    const box = 600;
    const bx = (W - box) / 2;
    const by = 120;
    if (heroImg) {
      ctx.save();
      drawRoundedRect(ctx, bx, by, box, box, 18);
      ctx.clip();
      ctx.drawImage(heroImg, bx, by, box, box);
      ctx.restore();
    }

    const fade = ctx.createLinearGradient(0, 620, 0, 820);
    fade.addColorStop(0, "rgba(24,17,19,0)");
    fade.addColorStop(1, "#181113");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 620, W, 200);

    const colX = [84, 576];
    const colMaxW = 365;
    ctx.font = `700 40px ${DECK_FONT}`;
    ctx.fillStyle = "#8f9cf0";
    ctx.fillText("Top Artists", colX[0], 940);
    ctx.fillText("Top Songs", colX[1], 940);

    for (let i = 0; i < 5; i++) {
      const y = 1016 + i * 82;
      if (artists[i]) {
        ctx.fillStyle = "#8f9cf0";
        ctx.font = `800 42px ${DECK_FONT}`;
        ctx.fillText(String(i + 1), colX[0], y);
        ctx.fillStyle = "#ff81f2";
        ctx.font = `700 42px ${DECK_FONT}`;
        ctx.fillText(truncateText(ctx, artists[i].artist, colMaxW), colX[0] + 58, y);
      }
      if (tracks[i]) {
        ctx.fillStyle = "#8f9cf0";
        ctx.font = `800 42px ${DECK_FONT}`;
        ctx.fillText(String(i + 1), colX[1], y);
        ctx.fillStyle = "#ff81f2";
        ctx.font = `700 42px ${DECK_FONT}`;
        ctx.fillText(truncateText(ctx, tracks[i].track, colMaxW), colX[1] + 58, y);
      }
    }

    const genres = getGenresList(data);
    ctx.fillStyle = "#8f9cf0";
    ctx.font = `600 36px ${DECK_FONT}`;
    ctx.fillText("Minutes Listened", 84, 1560);
    ctx.fillText("Top Genre", 576, 1560);

    ctx.fillStyle = "#ff81f2";
    ctx.font = `800 76px ${DECK_FONT}`;
    ctx.fillText(getMinutesLabel(data), 84, 1650);
    ctx.fillText(truncateText(ctx, data.top_genre || genres[0] || "Pop", 420), 576, 1650);

    drawSparkle(ctx, 108, 865, 16, "rgba(244, 143, 177, 0.55)");
    drawSparkle(ctx, W - 108, 865, 14, "rgba(197, 205, 250, 0.55)");
  }

  ctx.fillStyle = "#c5cdfa";
  ctx.font = `600 32px ${DECK_FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(`${String(year).toUpperCase()} WRAPPED ARCHIVE`, W - 84, H - 96);
  ctx.textAlign = "left";

  const filename = `wrapped_${year}_${mode}.png`;
  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/png");
  link.click();
  exportStatus.textContent = `Downloaded ${filename}`;
}

document.querySelectorAll(".mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    shareMode = btn.dataset.mode;
    document.querySelectorAll(".mode-btn").forEach(b => b.classList.toggle("active", b === btn));
    if (window.latestSummary) renderSharePreview(window.latestSummary);
  });
});

document.getElementById("downloadPngBtn").addEventListener("click", () => {
  if (!window.latestSummary) {
    document.getElementById("exportStatus").textContent = "Load summary.json first before exporting PNG.";
    return;
  }
  downloadSharePng(window.latestSummary, shareMode);
});