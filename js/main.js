/*
 * Start-up for both kinds of page: the home page (the grid) and a case-study page (widex.html and
 * the others, marked <body data-page="case">). Each page lists the same script files, in dependency
 * order; this one runs last (the home page adds scenery.js after it).
 */
"use strict";

/* a soft halo where the visitor clicks */
function initClickEcho() {
  if (REDUCED_MOTION) return;
  document.addEventListener("pointerdown", (e) => {
    const wave = document.createElement("span");
    wave.className = "wave";
    wave.style.left = e.clientX + "px";
    wave.style.top = e.clientY + "px";
    document.body.appendChild(wave);
    setTimeout(() => wave.remove(), 820);
  });
}

/* the footer link goes back to the top; on the home page the logo does too */
function initBackToTop({ logo }) {
  const toTop = (e) => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: scrollBehavior() });
  };
  if (logo) $("#brand").addEventListener("click", toTop);
  $("#ftTop").addEventListener("click", toTop);
}

/* the words: lists first, so their own data-t text is filled with the rest */
$$("[data-list]").forEach((el) => (el.innerHTML = LIST_TEMPLATES[el.dataset.list]()));
if ($("#spLogo")) $("#spLogo").innerHTML = LOGOS.uxplore;
fillText();

if (CASE_SLUG) {
  initDialogs();
  initCasePage();
  initHover();
  initTheme();
  initContrast();
  initLightbox();
  initClickEcho();
  initBackToTop({ logo: false });
} else if (!redirectOldCaseLinks()) {
  initGrid();
  restoreHomeScroll();
  initCaseTransitions();
  initDialogs();
  initHover();
  initTheme();
  initFilters();
  initContrast();
  initLightbox();
  initClickEcho();
  initBackToTop({ logo: true });
}
