/*
 * Writes one page per case study (widex.html, swisscard.html, …) from tools/case-page.html.
 * Run it with `npm run pages` after changing that template, adding a case study, or editing a case
 * study's title or summary (they become the page's title and link-preview text).
 * `npm run pages -- --check` only reports pages that are out of date (the tests use it).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

/* the content files are plain browser scripts: run them together to read GRID and CASE_CONTENT */
const sources = [
  "js/config.js",
  "js/content.js",
  ...fs.readdirSync(path.join(ROOT, "js/cases")).map((f) => `js/cases/${f}`),
];
const context = vm.createContext({});
vm.runInContext(sources.map(read).join("\n;\n") + "\n;globalThis.__out = { GRID, CASE_CONTENT };", context);
const { GRID, CASE_CONTENT } = context.__out;

const attr = (text) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/* rich-text marks (**bold**, *italic*, ==highlight==, [links](…)) are dropped for meta tags */
const plain = (text) =>
  text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*|==|\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
/* link previews show about 155 characters: cut at a word and add an ellipsis */
const clip = (text, max = 155) =>
  text.length <= max ? text : text.slice(0, text.lastIndexOf(" ", max - 1)) + "…";

const template = read("tools/case-page.html");
const check = process.argv.includes("--check");
const stale = [];

for (const { slug, locked } of GRID.filter((e) => e.type === "case")) {
  const c = CASE_CONTENT[slug];
  /* a password-protected case study keeps its story out of the page's preview text */
  const description = locked ? `${plain(c.title)}. A password-protected case study.` : plain(c.summary.text);
  const values = {
    slug,
    name: attr(c.name),
    title: attr(plain(c.title)),
    description: attr(clip(description)),
  };
  const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
  const file = path.join(ROOT, `${slug}.html`);
  if (check) {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== html) stale.push(`${slug}.html`);
  } else {
    fs.writeFileSync(file, html);
    console.log(`wrote ${slug}.html`);
  }
}

if (stale.length) {
  console.error(`Out of date: ${stale.join(", ")}. Run \`npm run pages\`.`);
  process.exit(1);
}
