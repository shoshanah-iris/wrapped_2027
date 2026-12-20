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
      <div class="recap-foot"><span>●</span><span>${escapeHtml(year)} WRAPPED ARCHIVE</span></div>
    `;
    return;
  }

  const heroSrc = artists[0]?.art || "";
  const heroHtml = heroSrc
    ? `<img class="recap-hero-img" src="${escapeHtml(heroSrc)}" alt="${escapeHtml(artists[0].artist)}" />`
    : `<div class="recap-hero-img rank-thumb fallback" style="width:100%;height:100%;font-size:2rem;">♪</div>`;

  preview.className = "share-preview mode-recap";
  preview.innerHTML = `
    <div class="recap-hero-wrap">${heroHtml}</div>
    <div class="recap-body">
      <div class="recap-cols">
        <div>
          <div class="recap-col-title">Top Artists</div>
          ${artists.map((a, i) => `<div class="recap-row"><span>${i + 1}</span>${escapeHtml(a.artist)}</div>`).join("")}
        </div>
        <div>
          <div class="recap-col-title">Top Songs</div>
          ${tracks.map((t, i) => `<div class="recap-row"><span>${i + 1}</span>${escapeHtml(t.track)}</div>`).join("")}
        </div>
      </div>
      <div>
        <div class="recap-stats">
          <div><div class="recap-stat-lbl">Minutes Listened</div><div class="recap-stat-val">${escapeHtml(minutes)}</div></div>
          <div><div class="recap-stat-lbl">Top Genre</div><div class="recap-stat-val">${escapeHtml(topGenre)}</div></div>
        </div>
        <div class="recap-foot"><span>●</span><span>${escapeHtml(year)} WRAPPED ARCHIVE</span></div>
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
  grad.addColorStop(0, "#ff6fa8");
  grad.addColorStop(0.35, "#8f9cf0");
  grad.addColorStop(0.7, "#6ee7b7");
  grad.addColorStop(1, "#6b3fa0");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, h);

  const mask = ctx.createLinearGradient(0, compact ? 0 : h * 0.45, 0, h);
  mask.addColorStop(0, compact ? "rgba(24,17,19,0)" : "rgba(26,18,22,0)");
  mask.addColorStop(1, "#181113");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, W, h);
}

async function downloadSharePng(data, mode) {
  const exportStatus = document.getElementById("exportStatus");
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const year = data.year || "2027";

  ctx.fillStyle = "#181113";
  ctx.fillRect(0, 0, W, H);

  if (mode === "genres") {
    drawSwirlBanner(ctx, W, 260, true);
    ctx.fillStyle = "#f48fb1";
    ctx.font = "italic 800 64px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("My Top Genres", W / 2, 345);
    ctx.textAlign = "left";

    const genres = getGenresList(data);
    const startY = 435;
    const step = 148;
    ctx.strokeStyle = "rgba(253, 246, 240, 0.28)";
    ctx.lineWidth = 3;

    genres.forEach((g, i) => {
      const y = startY + i * step;
      ctx.beginPath();
      ctx.moveTo(96, y - 62);
      ctx.lineTo(W - 96, y - 62);
      ctx.stroke();

      ctx.fillStyle = "#c5cdfa";
      ctx.font = "700 34px sans-serif";
      ctx.fillText(String(i + 1), 108, y + 12);

      ctx.fillStyle = "#fdf6f0";
      ctx.font = "italic 800 58px sans-serif";
      ctx.fillText(g, 176, y + 16);
    });
    ctx.beginPath();
    ctx.moveTo(96, startY + genres.length * step - 62);
    ctx.lineTo(W - 96, startY + genres.length * step - 62);
    ctx.stroke();
  } else {
    drawSwirlBanner(ctx, W, 780, false);
    const artists = (data.top_artists || []).slice(0, 5);
    const tracks = (data.top_tracks || []).slice(0, 5);
    const heroImg = await loadImageSafe(artists[0]?.art);

    const box = 560;
    const bx = (W - box) / 2;
    const by = 92;
    if (heroImg) {
      ctx.save();
      drawRoundedRect(ctx, bx, by, box, box, 16);
      ctx.clip();
      ctx.drawImage(heroImg, bx, by, box, box);
      ctx.restore();
    }

    const fade = ctx.createLinearGradient(0, 540, 0, 820);
    fade.addColorStop(0, "rgba(24,17,19,0)");
    fade.addColorStop(1, "#181113");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 540, W, 280);

    const colX = [84, 576];
    ctx.font = "700 30px sans-serif";
    ctx.fillStyle = "#f48fb1";
    ctx.fillText("Top Artists", colX[0], 770);
    ctx.fillText("Top Songs", colX[1], 770);

    for (let i = 0; i < 5; i++) {
      const y = 828 + i * 54;
      if (artists[i]) {
        ctx.fillStyle = "#c5cdfa";
        ctx.font = "700 30px sans-serif";
        ctx.fillText(String(i + 1), colX[0], y);
        ctx.fillStyle = "#fdf6f0";
        ctx.fillText(artists[i].artist.slice(0, 22), colX[0] + 42, y);
      }
      if (tracks[i]) {
        ctx.fillStyle = "#c5cdfa";
        ctx.font = "700 30px sans-serif";
        ctx.fillText(String(i + 1), colX[1], y);
        ctx.fillStyle = "#fdf6f0";
        ctx.fillText(tracks[i].track.slice(0, 22), colX[1] + 42, y);
      }
    }

    const genres = getGenresList(data);
    ctx.fillStyle = "#c5cdfa";
    ctx.font = "600 28px sans-serif";
    ctx.fillText("Minutes Listened", 84, 1140);
    ctx.fillText("Top Genre", 576, 1140);

    ctx.fillStyle = "#fdf6f0";
    ctx.font = "800 54px sans-serif";
    ctx.fillText(getMinutesLabel(data), 84, 1205);
    ctx.fillText((data.top_genre || genres[0] || "Pop").slice(0, 16), 576, 1205);
  }

  ctx.fillStyle = "#f48fb1";
  ctx.beginPath();
  ctx.arc(114, H - 76, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fdf6f0";
  ctx.font = "800 28px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${String(year).toUpperCase()} WRAPPED ARCHIVE`, W - 84, H - 66);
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
