// Smoke tests: the home page, every case-study page, the dialogs and key interactions work, with no script errors.
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;

const CASES = [
  { slug: "widex", label: "Case study: Widex", locked: true },
  { slug: "swisscard", label: "Case study: Swisscard" },
  { slug: "nrth", label: "Case study: NRTH" },
  { slug: "codefu", label: "Case study: CodeFu" },
];
const PASSWORD = "widex2024";

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  /* Chrome sometimes calls the page-to-page zoom off when a test clicks faster than a person would,
     and reports it as an error; the page itself is fine, so that one message is ignored */
  page.on("pageerror", (e) => /^Transition was aborted/.test(e.message) || errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/loaded/);
});
test.afterEach(() => expect(errors).toEqual([]));

async function unlock(page) {
  await expect(page.locator("#pwOverlay")).toBeVisible();
  await page.fill("#pwInput", PASSWORD);
  await page.keyboard.press("Enter");
}

for (const c of CASES) {
  test(`the ${c.slug} tile opens its own page, and the back button leads home`, async ({ page }) => {
    await page.getByRole("listitem", { name: c.label }).click();
    await expect(page).toHaveURL(new RegExp(`/${c.slug}$`));
    if (c.locked) await unlock(page);
    await expect(page.locator("#caseBody .cs-results")).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(`^${c.label.replace("Case study: ", "")} case study`));
    await page.locator("#caseBack").click();
    await expect(page).toHaveURL(/:\d+\/$/);
    await expect(page.locator("#grid .tile")).toHaveCount(14);
  });
}

test("old #links lead to the case study's page", async ({ page }) => {
  await page.goto("/#swisscard");
  await expect(page).toHaveURL(/\/swisscard$/);
  await expect(page.locator("#caseTitle")).toContainText("Shaping a user-friendly mobile flow");
});

test("addresses ending in .html still open the page", async ({ page }) => {
  await page.goto("/codefu.html");
  await expect(page.locator("#caseBody .cs-results")).toBeVisible();
});

test("a protected case study asks for the password on its own page", async ({ page }) => {
  await page.goto("/widex");
  await expect(page.locator("#caseView")).toBeHidden();
  await page.fill("#pwInput", "nope");
  await page.keyboard.press("Enter");
  await expect(page.locator("#pwError")).toBeVisible();
  await expect(page.getByRole("link", { name: "Email me for access" })).toHaveAttribute("href", /^mailto:/);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/:\d+\/$/);
});

test("once unlocked, a protected case study stays open in that tab", async ({ page }) => {
  await page.goto("/widex");
  await unlock(page);
  await expect(page.locator("#caseBody .cs-results")).toBeVisible();
  await page.reload();
  await expect(page.locator("#pwOverlay")).toBeHidden();
  await expect(page.locator("#caseBody .cs-results")).toBeVisible();
});

test("the button at the end of a case study leads back home", async ({ page }) => {
  await page.goto("/codefu");
  await page.locator(".cs-back-home a").click();
  await expect(page).toHaveURL(/:\d+\/$/);
});

test("the previous and next cards link to the neighbouring case studies", async ({ page }) => {
  await page.goto("/nrth");
  await expect(page.locator(".cs-nc-prev")).toHaveAttribute("href", "swisscard");
  await page.locator(".cs-nc-next").click();
  await expect(page).toHaveURL(/\/codefu$/);
});

test("every case-study page is up to date with its template and content", async () => {
  const { execFileSync } = require("child_process");
  execFileSync("node", ["tools/build-case-pages.js", "--check"]);
});

test("about, testimonial and work-history dialogs open and close", async ({ page }) => {
  for (const [tile, dialog] of [
    ['[aria-label="Intro card"]', "#aboutOverlay"],
    [".tile.testimonial", "#tmOverlay"],
    ['[aria-label="Work history"]', "#whOverlay"],
    ['[aria-label="Speaking"]', "#spOverlay"],
  ]) {
    await page.locator(tile).first().click();
    await expect(page.locator(dialog)).toHaveClass(/open/);
    await page.keyboard.press("Escape");
    await expect(page.locator(dialog)).toBeHidden();
  }
});

test("every piece of text is filled in from the content files", async ({ page }) => {
  const empty = await page.$$eval("[data-t]", (els) =>
    els.filter((e) => !e.textContent.trim()).map((e) => e.dataset.t),
  );
  expect(empty).toEqual([]);
  await expect(page.locator("#grid .tile")).toHaveCount(14);
});

test("filters bring matching tiles first", async ({ page }) => {
  await page.locator('.tabs button[data-f="testimonials"]').click();
  await expect(page.locator("#grid .tile").first()).toHaveClass(/testimonial/);
  await expect(page.locator("#grid .tile.dim").first()).toBeAttached();
});

test("the page never scrolls sideways", async ({ page }) => {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize().width);
});

test("no serious accessibility issues on the home page", async ({ page }) => {
  await expect(page.locator(".sk")).toHaveCount(0); /* wait for the loading placeholders to fade out */
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.filter((v) => ["serious", "critical"].includes(v.impact))).toEqual([]);
});

test("a case-study page keeps its title, back button and day/night switch in view", async ({ page }) => {
  await page.goto("/swisscard");
  await expect(page.locator("#brand")).toHaveCount(0);
  await page.evaluate(() => scrollTo(0, 2500));
  await expect(page.locator("#caseBarTitle")).toBeInViewport();
  await expect(page.locator("#caseBarTitle")).toContainText("Shaping a user-friendly mobile flow");
  const before = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.locator("#themeSw").click();
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .not.toBe(before);
  await page.locator("#caseBack").click();
  await expect(page).toHaveURL(/:\d+\/$/);
});

test("the browser Back button returns from a case study to the grid", async ({ page }) => {
  await page.getByRole("listitem", { name: "Case study: NRTH" }).click();
  await expect(page).toHaveURL(/\/nrth$/);
  await page.goBack();
  await expect(page).toHaveURL(/localhost:4173\/$/);
  await expect(page.locator("#grid .tile")).toHaveCount(14);
});

test("no serious accessibility issues on a case-study page", async ({ page }) => {
  await page.goto("/nrth");
  await expect(page.locator("#caseBody .cs-results")).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.filter((v) => ["serious", "critical"].includes(v.impact))).toEqual([]);
});

test("the theme choice is remembered", async ({ page }) => {
  await page.locator("#themeSw").click();
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
});

test("the lightbox steps through a case study's screenshots", async ({ page }) => {
  await page.goto("/swisscard");
  await page.locator("#caseBody .cs-shot").first().click();
  await expect(page.locator(".lb")).toHaveClass(/open/);
  const first = await page.locator(".lb img").getAttribute("src");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".lb img")).not.toHaveAttribute("src", first);
  await expect(page.locator(".lb-count")).toHaveText(/^2 \/ \d+$/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".lb")).not.toHaveClass(/open/);
});

test("quick scan hides the long copy, keeps the screens and shows both reading times", async ({ page }) => {
  await page.goto("/nrth");
  const full = Number((await page.locator('[data-time="full"]').textContent()).match(/\d+/)[0]);
  const scan = Number((await page.locator('[data-time="scan"]').textContent()).match(/\d+/)[0]);
  expect(scan).toBeLessThan(full);
  await page.locator('#caseMode button[data-mode="scan"]').click();
  await expect(page.locator("#caseBody .scan-hide").first()).toBeHidden();
  await expect(page.locator("#caseBody .cs-shot").first()).toBeVisible();
  await page.locator('#caseMode button[data-mode="full"]').click();
  await expect(page.locator("#caseBody .scan-hide")).toHaveCount(0);
});

test("contact links come from the config and external ones open in a new tab", async ({ page }) => {
  const linkedin = page.locator(".ft-links a").nth(1);
  await expect(linkedin).toHaveAttribute("href", /linkedin\.com/);
  await expect(linkedin).toHaveAttribute("target", "_blank");
  await expect(page.locator(".ft-links a").first()).toHaveAttribute("href", /^mailto:/);
});
