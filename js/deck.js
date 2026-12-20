const slides = Array.from(document.querySelectorAll(".slide"));
const progressBar = document.getElementById("progressBar");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const slideCounter = document.getElementById("slideCounter");
const loadStatus = document.getElementById("loadStatus");
let current = 0;

slides.forEach((_, idx) => {
  const seg = document.createElement("div");
  seg.className = "progress-segment";
  seg.innerHTML = '<div class="fill"></div>';
  seg.addEventListener("click", () => goTo(idx));
  progressBar.appendChild(seg);
});

function goTo(index) {
  current = Math.max(0, Math.min(slides.length - 1, index));
  slides.forEach((s, i) => s.classList.toggle("active", i === current));
  progressBar.querySelectorAll(".progress-segment").forEach((seg, i) => {
    seg.classList.toggle("done", i < current);
    seg.classList.toggle("active", i === current);
  });
  prevBtn.disabled = current === 0;
  nextBtn.disabled = current === slides.length - 1;
  slideCounter.textContent = `${current + 1} / ${slides.length}`;
}

prevBtn.addEventListener("click", () => goTo(current - 1));
nextBtn.addEventListener("click", () => goTo(current + 1));

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight" || e.key === " ") {
    e.preventDefault();
    goTo(current + 1);
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    goTo(current - 1);
  }
});

fetch("./summary.json")
  .then(res => {
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  })
  .then(data => renderSummary(data))
  .catch(() => {
    loadStatus.textContent = "Could not auto-fetch summary.json. Serve this folder with Python or click Load JSON.";
  });

document.getElementById("fileInput").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      renderSummary(parsed);
      loadStatus.textContent = `Loaded ${file.name}`;
    } catch {
      loadStatus.textContent = "Invalid JSON file.";
    }
  };
  reader.readAsText(file);
});

goTo(0);
