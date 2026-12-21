const slides = Array.from(document.querySelectorAll(".slide"));
const progressBar = document.getElementById("progressBar");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const slideCounter = document.getElementById("slideCounter");
const loadStatus = document.getElementById("loadStatus");
const fileInput = document.getElementById("fileInput");

let current = 0;
let progressSegments = [];
const slideMenuBtn = document.getElementById("slideMenuBtn");
const slideMenu = document.getElementById("slideMenu");
const slideMenuList = document.getElementById("slideMenuList");

let menuItems = [];

function buildProgress() {
  if (!progressBar) return;
  progressBar.innerHTML = "";
  progressSegments = slides.map((slide, idx) => {
    const seg = document.createElement("div");
    const title = slide.dataset.title || `Slide ${idx + 1}`;
    seg.className = "progress-segment";
    seg.dataset.index = String(idx);
    seg.setAttribute("role", "button");
    seg.setAttribute("tabindex", "0");
    seg.setAttribute("aria-label", `Go to slide ${idx + 1}: ${title}`);
    seg.title = `${idx + 1}. ${title}`;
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

function setMenuOpen(open) {
  if (!slideMenu || !slideMenuBtn) return;
  slideMenu.hidden = !open;
  slideMenuBtn.setAttribute("aria-expanded", String(open));
}

function buildSlideMenu() {
  if (!slideMenuList) return;
  slideMenuList.innerHTML = "";
  menuItems = slides.map((slide, idx) => {
    const title = slide.dataset.title || `Slide ${idx + 1}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slide-menu-item";
    btn.dataset.index = String(idx);
    btn.innerHTML = `<span class="slide-menu-num">${idx + 1}</span><span>${title}</span>`;

    btn.addEventListener("click", () => {
      goTo(idx);
      setMenuOpen(false);
    });

    slideMenuList.appendChild(btn);
    return btn;
  });
}

slideMenuBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  setMenuOpen(slideMenu.hidden);
});

document.addEventListener("click", (e) => {
  if (slideMenu && !slideMenu.hidden && !slideMenu.contains(e.target) && e.target !== slideMenuBtn) {
    setMenuOpen(false);
  }
});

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

  menuItems.forEach((item, i) => {
    item.classList.toggle("is-active", i === current);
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
  if (e.key === "Escape" && slideMenu && !slideMenu.hidden) {
    setMenuOpen(false);
    slideMenuBtn?.focus();
    return;
  }
  if (e.target?.closest(".top100-scroll, .slide-menu")) return;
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
buildSlideMenu();
goTo(0);