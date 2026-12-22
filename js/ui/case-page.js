/*
 * Case-study pages (widex.html, swisscard.html, nrth.html, codefu.html): each is its own page, built
 * from the case's content file. It keeps a sidebar index in sync, offers two reading modes (the full
 * story or a quick scan) with reading times, links to the previous and next case studies, and asks
 * for the password first on a protected case study. Leaving a tile for its page, and coming back,
 * zooms between the tile and the page's cover (see the view transitions in case-study.css).
 */
"use strict";

const CASE_SLUG = document.body.dataset.slug || null; /* set on case pages only */
const caseView = $("#caseView"),
  caseHero = $("#caseHero"),
  caseKicker = $("#caseKicker"),
  caseTitle = $("#caseTitle"),
  caseBody = $("#caseBody"),
  caseToc = $("#caseToc"),
  caseMode = $("#caseMode"),
  caseModeNote = $("#caseModeNote");

let placeModeThumb = () => {};

/* ---- addresses: without ".html"; the host finds the file (vercel.json, http-server) ---- */
const caseUrl = (slug) => slug;
const HOME_URL = "./";
const caseOrder = () => GRID.filter((e) => e.type === "case").map((e) => e.slug);

/* ---- password gate: unlocking lasts until the browser tab is closed ---- */
const isProtected = (slug) => !!GRID.find((e) => e.slug === slug)?.locked;
const isUnlocked = (slug) => storage.session.get(`unlocked:${slug}`) === "1";
const isLocked = (slug) => isProtected(slug) && !isUnlocked(slug);
const rememberUnlocked = (slug) => storage.session.set(`unlocked:${slug}`, "1");

/* ---- leaving for a case study and coming back home ---- */
/* the home page remembers where the visitor was, so coming back lands on the same tile */
function goToCase(slug, tile) {
  storage.session.set("homeScroll", String(Math.round(scrollY)));
  storage.session.set("fromHome", slug);
  if (tile) $(".tile-in", tile).style.viewTransitionName = "case-cover";
  location.href = caseUrl(slug);
}
function goHome() {
  storage.session.set("toHome", CASE_SLUG || "");
  location.href = HOME_URL;
}

/* ---- content ---- */
function buildCaseContent(slug) {
  const c = CASE_CONTENT[slug];
  caseKicker.textContent = c.kicker;
  caseTitle.textContent = c.title;
  $("#caseBarTitle").innerHTML = `<b>${rich(c.name)}</b><span>${rich(c.title)}</span>`;
  caseHero.innerHTML = coverHtml(slug);
  caseBody.innerHTML = c.html + caseNavHtml(slug);
  buildToc();
  applyReadMode();
}

/* previous and next case studies, in grid order */
function caseNavHtml(slug) {
  const order = caseOrder(),
    i = order.indexOf(slug);
  const prev = order[(i - 1 + order.length) % order.length],
    next = order[(i + 1) % order.length];
  const card = (s, dir) => caseNavCardHtml(s, dir, { href: caseUrl(s), locked: isLocked(s) });
  return `<nav class="cs-case-nav" aria-label="${esc(SITE.caseStudy.more)}">${card(prev, "prev")}${next !== prev ? card(next, "next") : ""}</nav><p class="cs-back-home"><a class="btn" href="${HOME_URL}">${ICONS.back}${rich(SITE.caseStudy.backEnd)}</a></p>`;
}

/* ---- sidebar index ---- */
function buildToc() {
  const sections = $$("section[id]", caseBody).filter((s) => $(".cs-eyebrow", s));
  caseToc.innerHTML = `<ol>${sections
    .map((s) => `<li><a href="#${s.id}">${$(".cs-eyebrow", s).innerHTML}</a></li>`)
    .join("")}</ol>`;
  caseToc.hidden = false;
}

function syncToc() {
  const links = $$("a[href^='#']", caseToc).filter((a) => !a.parentElement.hidden);
  let current = null;
  links.forEach((a) => {
    const target = $(a.getAttribute("href"), caseView);
    if (target && target.getBoundingClientRect().top < innerHeight * 0.35) current = a;
  });
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 4) current = links.at(-1);
  links.forEach((a) => a.classList.toggle("on", a === current));
}

/* jump links and the sidebar scroll smoothly, clear of the floating controls, and leave the URL alone */
function scrollCaseTo(hash) {
  const target = $(hash, caseView);
  if (!target) return;
  scrollTo({ top: target.getBoundingClientRect().top + scrollY - 90, behavior: scrollBehavior() });
}

/* ---- reading modes: the full story, or a quick scan of screens, prototypes, role and impact ---- */
/* what a quick scan keeps; anything that holds one of these stays, the rest of the copy is hidden */
const SCAN_KEEP =
  ".cs-rows, .cs-stats, .cs-impact, .cs-metrics, .cs-live, .cs-shots, .cs-shots-intro, .cs-phones, .cs-proto, .cs-case-nav, .cs-back-home";
/* headings stay as signposts inside anything that is kept */
const SCAN_HEAD = ".cs-eyebrow, .cs-h, .cs-inshort > h2, .cs-dec-top, .cs-dec > h3, .cs-step-n, .cs-step h3";
let readMode = storage.get("caseMode") === "scan" ? "scan" : "full";

function markScanHidden() {
  const walk = (parent) => {
    for (const el of parent.children) {
      if (el.matches(SCAN_KEEP) || el.matches(SCAN_HEAD)) continue;
      if (el.matches(".cs-sub-h")) {
        /* a sub-heading stays only when it introduces something kept */
        if (!el.nextElementSibling?.matches(SCAN_KEEP)) el.classList.add("scan-hide");
      } else if (el.querySelector(SCAN_KEEP)) walk(el);
      else el.classList.add("scan-hide");
    }
  };
  walk(caseBody);
}
const clearScanHidden = () => $$(".scan-hide", caseBody).forEach((el) => el.classList.remove("scan-hide"));

/* reading time: about 220 words a minute, plus ~10 seconds for each screenshot or prototype */
function readMinutes({ scan }) {
  const copy = caseBody.cloneNode(true);
  $$(`.cs-case-nav, .cs-back-home, .cs-foot, .cs-anchors${scan ? ", .scan-hide" : ""}`, copy).forEach((el) =>
    el.remove(),
  );
  const words = (copy.textContent.match(/\S+/g) || []).length;
  const shots = $$(".cs-shot, .cs-proto", copy).length;
  return Math.max(1, Math.round(words / 220 + (shots * 10) / 60));
}

function applyReadMode() {
  const scan = readMode === "scan";
  $$("button", caseMode).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === readMode)));
  caseModeNote.hidden = !scan;
  caseBody.classList.toggle("is-scan", scan);

  clearScanHidden();
  const minutes = { full: readMinutes({ scan: false }) };
  markScanHidden();
  minutes.scan = readMinutes({ scan: true });
  if (!scan) clearScanHidden();
  for (const [mode, min] of Object.entries(minutes)) {
    const time = $(`[data-time="${mode}"]`, caseMode);
    time.textContent = fill(SITE.caseStudy.readTime, { min });
    time.setAttribute("aria-label", fill(SITE.caseStudy.readTimeLabel, { min }));
  }
  placeModeThumb();

  /* the sidebar only lists sections that are showing */
  $$("a[href^='#']", caseToc).forEach((a) => {
    a.parentElement.hidden = !!$(a.getAttribute("href"), caseBody)?.classList.contains("scan-hide");
  });
  syncToc();
}

function setReadMode(mode) {
  if (readMode === mode) return;
  readMode = mode;
  storage.set("caseMode", mode);
  applyReadMode();
  /* the content eases in so the change reads as one smooth step */
  if (!REDUCED_MOTION)
    caseBody.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 320, easing: "cubic-bezier(0.3, 0.8, 0.25, 1)" },
    );
  /* keep the switch in view so the change shows right where the click happened */
  if (caseMode.getBoundingClientRect().top < 0) caseMode.scrollIntoView({ block: "start" });
}

/* ---- the page ---- */
function showCase() {
  buildCaseContent(CASE_SLUG);
  caseView.hidden = false;
  /* a link to a section (/widex#wx-process) lands on it once the content is there */
  if (location.hash) requestAnimationFrame(() => scrollCaseTo(location.hash));
}

function initCasePage() {
  document.title = fill(SITE.caseStudy.pageTitle, { name: CASE_CONTENT[CASE_SLUG].name });
  placeModeThumb = slidingThumb($(".cs-mode-seg", caseMode));
  $$("button", caseMode).forEach((b) => b.addEventListener("click", () => setReadMode(b.dataset.mode)));

  /* the back button in the top bar and the button at the end lead back to the grid, where the visitor left it */
  ["#caseBack", ".cs-back-home a"].forEach((sel) =>
    document.addEventListener("click", (e) => {
      const a = e.target.closest(sel);
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      goHome();
    }),
  );
  /* in-page links: the "jump to section" bar and the sidebar index */
  caseView.addEventListener("click", (e) => {
    const a = e.target.closest(".cs-anchors a, .case-toc a[href^='#']");
    if (!a) return;
    e.preventDefault();
    scrollCaseTo(a.getAttribute("href"));
  });
  addEventListener("scroll", () => requestAnimationFrame(syncToc), { passive: true });
  /* Escape goes home, unless a dialog or the lightbox is open (they close first) */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !document.querySelector(".modal-overlay.open, .pw-overlay.open, .lb.open"))
      goHome();
  });

  if (isLocked(CASE_SLUG)) {
    caseView.hidden = true;
    requestUnlock(CASE_SLUG, showCase);
  } else showCase();
}

/* ---- home page: old #slug links now lead to the case study's own page ---- */
function redirectOldCaseLinks() {
  const go = () => {
    const slug = location.hash.slice(1).toLowerCase();
    if (!CASE_CONTENT[slug]) return false;
    location.replace(caseUrl(slug));
    return true;
  };
  addEventListener("hashchange", go);
  return go();
}

/* ---- the zoom between a tile and its page (cross-document view transitions) ---- */
function initCaseTransitions() {
  /* coming back home from a case study: its tile receives the cover */
  addEventListener("pagereveal", (e) => {
    const vt = e.viewTransition;
    const from = window.navigation?.activation?.from?.url || "";
    const slug = storage.session.get("toHome") || from.match(/\/([a-z]+)(?:\.html)?(?:[?#].*)?$/)?.[1];
    storage.session.set("toHome", "");
    if (!vt) return;
    const tile = slug && tileOf(slug);
    if (!tile) return;
    const inner = $(".tile-in", tile);
    inner.style.viewTransitionName = "case-cover";
    const done = () => (inner.style.viewTransitionName = "");
    vt.finished.then(done, done);
  });
  /* back from the browser's page cache: the tile that zoomed away is a normal tile again */
  addEventListener("pageshow", () =>
    $$(".tile-in", grid).forEach((el) => (el.style.viewTransitionName = "")),
  );
}

/* the grid is back where the visitor left it (after the content and covers are laid out) */
function restoreHomeScroll() {
  const y = Number(storage.session.get("homeScroll"));
  const returning = storage.session.get("fromHome");
  storage.session.set("fromHome", "");
  if (returning && y > 0) scrollTo(0, y);
}
