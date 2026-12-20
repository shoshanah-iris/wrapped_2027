const slides = Array.from(document.querySelectorAll(".slide"));
const progressBar = document.getElementById("progressBar");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const slideCounter = document.getElementById("slideCounter");
const loadStatus = document.getElementById("loadStatus");
const fileInput = document.getElementById("fileInput");

let current = 0;
let progressSegments = [];

function buildProgress() {
  if (!progressBar) return;
  progressBar.innerHTML = "";
  progressSegments = slides.map((_, idx) => {
    const seg = document.createElement("div");
    seg.className = "progress-segment";
    seg.dataset.index = String(idx);
    seg.setAttribute("role", "button");
    seg.setAttribute("tabindex", "0");
    seg.setAttribute("aria-label", `Go to slide ${idx + 1}`);
    seg.innerHTML = '<div class="fill"></div>';

    const jump = () => goTo(idx);
    seg.addEventListener("click", jump);
    seg.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        jump();
      }
    });

    progressBar.appendChild(seg);
    return seg;
  });
}

function goTo(index) {
  if (!slides.length) return;
  current = Math.max(0, Math.min(index, slides.length - 1));

  slides.forEach((slide, i) => {
    slide.classList.toggle("active", i === current);
  });

  progressSegments.forEach((seg, i) => {
    seg.classList.toggle("active", i === current);
    seg.classList.toggle("done", i < current);
  });

  if (slideCounter) {
    slideCounter.textContent = `${current + 1} / ${slides.length}`;
  }
  if (prevBtn) prevBtn.disabled = current === 0;
  if (nextBtn) nextBtn.disabled = current === slides.length - 1;
}

prevBtn?.addEventListener("click", () => goTo(current - 1));
nextBtn?.addEventListener("click", () => goTo(current + 1));

window.addEventListener("keydown", (e) => {
  if (e.target?.closest(".top100-scroll")) return;
  if (e.key === "ArrowRight" || e.key === " ") {
    e.preventDefault();
    goTo(current + 1);
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    goTo(current - 1);
  }
});

fetch("./summary.json")
  .then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  })
  .then((data) => {
    window.latestSummary = data;
    renderSummary(data);
  })
  .catch(() => {
    if (loadStatus) {
      loadStatus.textContent =
        "Could not auto-fetch summary.json. Serve this folder with Python or click Load JSON.";
    }
  });

fileInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      window.latestSummary = parsed;
      renderSummary(parsed);
      if (loadStatus) loadStatus.textContent = `Loaded ${file.name}`;
    } catch {
      if (loadStatus) loadStatus.textContent = "Invalid JSON file.";
    }
  };
  reader.readAsText(file);
});

buildProgress();
goTo(0);