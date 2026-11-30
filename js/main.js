/* LUMEN Portfolio — 文件夹驱动内容 + 紧密拼接布局 */

(function () {
  "use strict";

  const GAP_X = 16; // 横向间距（列与列之间）
  const GAP_Y = 30; // 纵向间距（上下作品之间）
  // 边距 = 页面容器留白（与视频库一致），不额外 padding
  const state = {
    data: null,
    imageAspects: new Map(), // id -> w/h
    videoAspects: new Map(),
    filter: "all",
  };

  /* ---------- 基础：导航 / 滚动 ---------- */
  const nav = document.querySelector(".nav");
  const onScroll = () => {
    if (!nav) return;
    nav.classList.toggle("scrolled", window.scrollY > 24);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const toggle = document.querySelector(".nav-toggle");
  const navLinks = document.querySelector(".nav-links");
  if (toggle && navLinks) {
    toggle.addEventListener("click", () => {
      const open = navLinks.classList.toggle("open");
      toggle.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
    navLinks.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        navLinks.classList.remove("open");
        toggle.classList.remove("open");
      })
    );
  }

  /* ---------- Reveal on scroll ---------- */
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.1, rootMargin: "0px 0px -30px 0px" }
  );
  function observeReveals() {
    document.querySelectorAll(".reveal:not(.in)").forEach((el) => io.observe(el));
  }
  // 立即触发首屏入场，不等 content.json
  observeReveals();
  // 兜底：JS 正常跑起来 1.2s 后强制显示，避免任何原因卡住
  setTimeout(() => {
    document.querySelectorAll(".reveal:not(.in)").forEach((el) => el.classList.add("in"));
  }, 1200);

  /* ---------- 内容加载 ---------- */
  async function loadContent() {
    const urls = ["content.json", "js/content.js"];
    for (const url of ["content.json?ts=" + Date.now()]) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok) return await res.json();
      } catch (_) {}
    }
    // 静态回退：build.py 生成的 content.json
    try {
      const res = await fetch("content.json");
      if (res.ok) return await res.json();
    } catch (_) {}
    return { images: [], videos: [], photoCategories: [], videoCategories: [] };
  }

  /* ---------- 图片尺寸：直接读 content.json 里的 width/height，无需下载原图 ---------- */
  function buildAspectMap(list, map) {
    list.forEach((it) => {
      const w = it.width || 0;
      const h = it.height || 0;
      map.set(it.id, w > 0 && h > 0 ? w / h : 0.75);
    });
  }

  /* ---------- 竖版瀑布流 ----------
     多列纵向流动。横纵间距分别由 GAP_X / GAP_Y 控制。
     每张放进当前最矮的列，自然错落；边距由外层 .container 控制 */
  function layoutJustified(container, items, aspectMap, opts = {}) {
    const compact = opts.compact || false;
    container.innerHTML = "";
    container.style.padding = "0";
    container.style.width = "100%";

    const width = container.clientWidth;
    if (width <= 0 || !items.length) return;

    const gapX = GAP_X;
    const gapY = GAP_Y;

    // 列数：按宽度估算，竖版画廊略少列（格子更大更高）
    let cols = Math.round(width / (compact ? 340 : 240));
    cols = Math.max(2, Math.min(compact ? 3 : 5, cols));
    if (width < 560) cols = 2;

    const colW = (width - gapX * (cols - 1)) / cols;

    const wrap = document.createElement("div");
    wrap.className = "mgrid";
    wrap.style.display = "flex";
    wrap.style.gap = gapX + "px";
    wrap.style.alignItems = "flex-start";
    wrap.style.width = "100%";

    const colEls = [];
    const colH = new Array(cols).fill(0);

    for (let i = 0; i < cols; i++) {
      const col = document.createElement("div");
      col.className = "mcol";
      col.style.flex = "0 0 " + colW + "px";
      col.style.width = colW + "px";
      col.style.display = "flex";
      col.style.flexDirection = "column";
      col.style.gap = gapY + "px";
      wrap.appendChild(col);
      colEls.push(col);
    }

    items.forEach((it) => {
      const a = aspectMap.get(it.id) || 1;
      const h = colW / a;

      // 放进当前最矮的列 → 错落效果
      let target = 0;
      for (let i = 1; i < cols; i++) {
        if (colH[i] < colH[target]) target = i;
      }

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "mcell";
      cell.style.width = "100%";
      cell.dataset.id = it.id;
      cell.dataset.type = it.type;
      cell.setAttribute("aria-label", it.name || it.id);

      const frame = document.createElement("div");
      frame.className = "mframe";
      frame.style.paddingTop = (1 / a) * 100 + "%";

      const img = document.createElement("img");
      img.src = it.thumb || (it.type === "video" ? it.poster || it.file : it.file);
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      frame.appendChild(img);

      if (it.type === "video") {
        const play = document.createElement("span");
        play.className = "jplay";
        play.innerHTML =
          '<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M6 4.5v9l8-4.5-8-4.5z" fill="currentColor"/></svg>';
        frame.appendChild(play);
      }

      cell.appendChild(frame);
      colEls[target].appendChild(cell);
      colH[target] += h + gapY;
    });

    container.appendChild(wrap);
  }

  /* ---------- 卡片（精选 / 视频库备用） ---------- */
  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function mediaCard(it, index, opts = {}) {
    const showLabel = opts.showLabel !== false;
    const src = it.thumb || (it.type === "video" ? it.poster || it.file : it.file);
    return `
      <a class="card" href="#" data-id="${it.id}" data-type="${it.type}">
        <div class="card-media ${opts.ratio || "ratio-landscape"}">
          <img src="${src}" alt="" loading="lazy" />
          ${
            it.type === "video"
              ? `<div class="play-badge"><span></span></div>`
              : ""
          }
        </div>
        ${
          showLabel
            ? `<div class="card-body">
                <div>
                  <h3 class="card-title">${it.name.replace(/\.[^.]+$/, "")}</h3>
                  <div class="card-meta">${it.category || ""}</div>
                </div>
                <div class="card-index">${pad(index + 1)}</div>
              </div>`
            : ""
        }
      </a>`;
  }

  /* ---------- 主页精选：横向排列（不用瀑布流）---------- */
  function renderHomeStrip(container, items, aspectMap) {
    if (!container) return;
    container.innerHTML = "";
    container.style.padding = "0";
    container.style.width = "100%";

    const width = container.clientWidth;
    if (width <= 0 || !items.length) return;

    const gapX = GAP_X;
    const gapY = GAP_Y;

    // 统一高度，宽度随比例 → 横向一排
    const rowH = Math.max(180, Math.min(320, width / 4.2));
    const maxW = width;

    const row = document.createElement("div");
    row.className = "hstrip";
    row.style.display = "flex";
    row.style.flexWrap = "wrap";
    row.style.gap = gapY + "px " + gapX + "px";
    row.style.width = "100%";

    items.forEach((it) => {
      const a = aspectMap.get(it.id) || 1;
      let w = rowH * a;
      // 单张过宽就压缩到不超过行宽的一半
      if (w > maxW * 0.55) w = maxW * 0.55;

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "mcell";
      cell.style.width = w + "px";
      cell.style.height = rowH + "px";
      cell.style.flex = "0 0 auto";
      cell.dataset.id = it.id;
      cell.dataset.type = it.type;
      cell.setAttribute("aria-label", it.name || it.id);

      const frame = document.createElement("div");
      frame.className = "mframe";
      frame.style.paddingTop = "0";
      frame.style.height = "100%";

      const img = document.createElement("img");
      img.src = it.thumb || (it.type === "video" ? it.poster || it.file : it.file);
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      frame.appendChild(img);

      if (it.type === "video") {
        const play = document.createElement("span");
        play.className = "jplay";
        play.innerHTML =
          '<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M6 4.5v9l8-4.5-8-4.5z" fill="currentColor"/></svg>';
        frame.appendChild(play);
      }

      cell.appendChild(frame);
      row.appendChild(cell);
    });

    container.appendChild(row);
  }

  /* ---------- 灯箱 ---------- */
  const lightbox = document.getElementById("lightbox");
  let lbList = [];
  let lbIndex = 0;

  function openLightbox(id, type) {
    if (!lightbox) return;
    const list =
      type === "video" ? state.data.videos || [] : state.data.images || [];
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return;
    lbList = list;
    lbIndex = idx;
    renderLightbox();
    lightbox.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function renderLightbox() {
    const item = lbList[lbIndex];
    if (!item || !lightbox) return;
    const mediaWrap = lightbox.querySelector(".lightbox-media");
    const type = item.type;

    // 保留 nav / close 按钮
    const keep = Array.from(mediaWrap.children).filter(
      (el) =>
        el.classList.contains("lightbox-close") ||
        el.classList.contains("lightbox-nav")
    );
    mediaWrap.innerHTML = "";
    keep.forEach((el) => mediaWrap.appendChild(el));

    if (type === "video") {
      const v = document.createElement("video");
      v.controls = true;
      v.playsInline = true;
      v.preload = "metadata";
      if (item.poster) v.poster = item.poster;
      const s = document.createElement("source");
      s.src = item.file;
      s.type = "video/mp4";
      v.appendChild(s);
      mediaWrap.appendChild(v);
    } else {
      const img = document.createElement("img");
      img.src = item.file;
      img.alt = "";
      mediaWrap.appendChild(img);
    }
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("open");
    document.body.style.overflow = "";
    const v = lightbox.querySelector("video");
    if (v) v.pause();
  }

  function navLightbox(dir) {
    if (!lbList.length) return;
    lbIndex = (lbIndex + dir + lbList.length) % lbList.length;
    renderLightbox();
  }

  document.addEventListener("click", (e) => {
    const cell = e.target.closest(".mcell, .card[data-id]");
    if (cell && cell.dataset.id) {
      e.preventDefault();
      openLightbox(cell.dataset.id, cell.dataset.type || "image");
    }
  });

  if (lightbox) {
    lightbox.querySelector(".lightbox-close")?.addEventListener("click", closeLightbox);
    lightbox.querySelector(".lightbox-nav.prev")?.addEventListener("click", () => navLightbox(-1));
    lightbox.querySelector(".lightbox-nav.next")?.addEventListener("click", () => navLightbox(1));
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
    document.addEventListener("keydown", (e) => {
      if (!lightbox.classList.contains("open")) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") navLightbox(-1);
      if (e.key === "ArrowRight") navLightbox(1);
    });
  }

  /* ---------- 分类筛选 ---------- */
  function renderPills(pillsRoot, cats, onPick) {
    if (!pillsRoot) return;
    const all = `<button class="pill active" data-filter="all">全部</button>`;
    const rest = cats
      .map((c) => `<button class="pill" data-filter="${c.id}">${c.label}</button>`)
      .join("");
    pillsRoot.innerHTML = cats.length ? all + rest : "";
    pillsRoot.querySelectorAll(".pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        pillsRoot.querySelectorAll(".pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        onPick(btn.dataset.filter);
      });
    });
  }

  /* ---------- 页面初始化 ---------- */
  async function init() {
    const data = await loadContent();
    state.data = data;

    const images = data.images || [];
    const videos = data.videos || [];

    buildAspectMap(images, state.imageAspects);
    buildAspectMap(videos, state.videoAspects);

    /* 主页 */
    const featImgs = images.filter((x) => x.featured).slice(0, 6);
    const featVids = videos.filter((x) => x.featured).slice(0, 4);

    const homeImgs = document.querySelector("[data-featured='images']");
    const homeVids = document.querySelector("[data-featured='videos']");
    if (homeImgs) renderHomeStrip(homeImgs, featImgs, state.imageAspects);
    if (homeVids) renderHomeStrip(homeVids, featVids, state.videoAspects);

    const setStat = (k, v) => {
      const el = document.querySelector(`[data-stat='${k}']`);
      if (el) el.textContent = v;
    };
    setStat("images", pad(images.length));
    setStat("videos", pad(videos.length));
    setStat(
      "categories",
      pad((data.photoCategories || []).length + (data.videoCategories || []).length)
    );

    /* 图片库 / 视频库 —— 精选作品只出现在主页精选区，不在库里重复 */
    const galleryRoot = document.querySelector("[data-gallery]");
    if (galleryRoot) {
      const kind = galleryRoot.getAttribute("data-gallery");
      const isVideo = kind === "videos";
      const items = (isVideo ? videos : images).filter((x) => !x.featured);
      const aspects = isVideo ? state.videoAspects : state.imageAspects;
      const cats = isVideo ? data.videoCategories || [] : data.photoCategories || [];
      const pillsRoot = document.querySelector("[data-pills]");
      const countEl = document.querySelector("[data-count]");

      const paint = () => {
        const list =
          state.filter === "all"
            ? items
            : items.filter((x) => x.category === state.filter);
        layoutJustified(galleryRoot, list, aspects, {
          compact: isVideo,
        });
        if (countEl) countEl.textContent = `${list.length} 件作品`;
      };

      renderPills(pillsRoot, cats, (f) => {
        state.filter = f;
        paint();
      });
      paint();
    }

    /* 兼容旧 featured 网格（若存在） */
    document.querySelectorAll("[data-featured='images'] .card, [data-featured='videos'] .card");

    const yearEl = document.querySelector("[data-year]");
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    observeReveals();
  }

  let resizeTimer;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (Math.abs(window.innerWidth - lastW) < 2) return;
      lastW = window.innerWidth;
      relayout();
    }, 180);
  });

  function relayout() {
    if (!state.data) return;
    const images = state.data.images || [];
    const videos = state.data.videos || [];

    const homeImgs = document.querySelector("[data-featured='images']");
    if (homeImgs) {
      const feat = images.filter((x) => x.featured).slice(0, 6);
      renderHomeStrip(homeImgs, feat, state.imageAspects);
    }

    const galleryRoot = document.querySelector("[data-gallery]");
    if (galleryRoot) {
      const isVideo = galleryRoot.getAttribute("data-gallery") === "videos";
      const items = (isVideo ? videos : images).filter((x) => !x.featured);
      const aspects = isVideo ? state.videoAspects : state.imageAspects;
      const list =
        state.filter === "all"
          ? items
          : items.filter((x) => x.category === state.filter);
      layoutJustified(galleryRoot, list, aspects, { compact: isVideo });
    }
  }

  init();
})();
