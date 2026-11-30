/* LUMEN Portfolio — 文件夹驱动内容 + 紧密拼接布局 */

(function () {
  "use strict";

  const GAP = 12; // 作品之间的缝隙（间距）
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

  /* ---------- 图片尺寸 ---------- */
  function measure(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve({ w: img.naturalWidth || 3, h: img.naturalHeight || 4, ok: true });
      img.onerror = () => resolve({ w: 3, h: 4, ok: false });
      img.src = src;
    });
  }

  async function measureAll(list, map) {
    await Promise.all(
      list.map(async (it) => {
        const src = it.poster || it.file;
        const m = await measure(src);
        map.set(it.id, m.w / m.h);
      })
    );
  }

  /* ---------- Justified 布局 ----------
     同一行等高，行高 = (容器宽 - (n-1)*gap) / Σ宽高比
     缝隙与外边距均为 GAP */
  function layoutJustified(container, items, aspectMap, opts = {}) {
    const compact = opts.compact || false;
    container.innerHTML = "";
    container.style.padding = "0";
    container.style.width = "100%";

    // 边距由外层 .container 控制（与视频库一致）；这里只处理作品间距
    const width = container.clientWidth;
    if (width <= 0 || !items.length) return;

    const gap = GAP;
    // 目标行高：桌面约 280px，视频更舒展
    const targetRowH = compact
      ? Math.min(260, Math.max(160, width / 4))
      : Math.min(300, Math.max(180, width / 5));
    const maxRowH = targetRowH * 1.8;

    let row = [];
    let rowAspect = 0;

    const flushRow = (isLast) => {
      if (!row.length) return;
      const n = row.length;
      const usable = width - gap * (n - 1);
      // 末行同样顶满右缘，高度不超过 maxRowH（避免单张被拉得过高）
      let h = usable / rowAspect;
      h = Math.min(h, maxRowH);
      if (!isLast) h = Math.min(h, maxRowH);

      const rowEl = document.createElement("div");
      rowEl.className = "jrow";
      rowEl.style.height = h + "px";
      rowEl.style.gap = gap + "px";
      rowEl.style.marginBottom = isLast ? "0" : gap + "px";

      row.forEach((it) => {
        const a = aspectMap.get(it.id) || 1;
        const w = a * h;
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "jcell";
        cell.style.width = w + "px";
        cell.dataset.id = it.id;
        cell.dataset.type = it.type;
        cell.setAttribute("aria-label", it.name || it.id);

        const img = document.createElement("img");
        img.src = it.type === "video" ? it.poster || it.file : it.file;
        img.alt = "";
        img.loading = "lazy";
        img.draggable = false;

        if (it.type === "video") {
          const play = document.createElement("span");
          play.className = "jplay";
          play.innerHTML =
            '<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M6 4.5v9l8-4.5-8-4.5z" fill="currentColor"/></svg>';
          cell.appendChild(img);
          cell.appendChild(play);
        } else {
          cell.appendChild(img);
        }
        rowEl.appendChild(cell);
      });

      container.appendChild(rowEl);
      row = [];
      rowAspect = 0;
    };

    for (const it of items) {
      const a = aspectMap.get(it.id) || 1;
      row.push(it);
      rowAspect += a;
      const wAtTarget = rowAspect * targetRowH + gap * (row.length - 1);
      if (wAtTarget >= width) {
        const isLast = items.indexOf(it) === items.length - 1;
        flushRow(isLast);
      }
    }
    flushRow(true);
  }

  /* ---------- 卡片（精选 / 视频库备用） ---------- */
  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function mediaCard(it, index, opts = {}) {
    const showLabel = opts.showLabel !== false;
    const src = it.type === "video" ? it.poster || it.file : it.file;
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

  /* ---------- 主页精选：紧密条带 ---------- */
  function renderHomeStrip(container, items, aspectMap) {
    if (!container) return;
    // 精选用横向 justified 两行内，更像精选墙
    layoutJustified(container, items, aspectMap, { compact: false });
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

    const title = item.name ? item.name.replace(/\.[^.]+$/, "") : item.id;
    const set = (sel, val) => {
      const el = lightbox.querySelector(sel);
      if (el) el.textContent = val || "";
    };
    set("[data-lb-cat]", item.category);
    set("[data-lb-title]", title);
    set("[data-lb-note]", "");
    set("[data-lb-year]", "");
    set("[data-lb-loc]", item.file);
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
    const cell = e.target.closest(".jcell, .card[data-id]");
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

    await Promise.all([
      measureAll(images, state.imageAspects),
      measureAll(videos, state.videoAspects),
    ]);

    /* 主页 */
    const featImgs = images.filter((x) => x.featured).slice(0, 6);
    const featVids = videos.filter((x) => x.featured).slice(0, 4);

    const homeImgs = document.querySelector("[data-featured='images']");
    const homeVids = document.querySelector("[data-featured='videos']");
    if (homeImgs) renderHomeStrip(homeImgs, featImgs, state.imageAspects);
    if (homeVids) {
      // 精选视频：两列宽卡，保留播放钮
      homeVids.innerHTML = featVids
        .map((it, i) => mediaCard(it, i, { ratio: "ratio-video", showLabel: true }))
        .join("");
    }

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

    /* 图片库 / 视频库 */
    const galleryRoot = document.querySelector("[data-gallery]");
    if (galleryRoot) {
      const kind = galleryRoot.getAttribute("data-gallery");
      const isVideo = kind === "videos";
      const items = isVideo ? videos : images;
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
      layoutJustified(homeImgs, feat, state.imageAspects);
    }

    const galleryRoot = document.querySelector("[data-gallery]");
    if (galleryRoot) {
      const isVideo = galleryRoot.getAttribute("data-gallery") === "videos";
      const items = isVideo ? videos : images;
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
