import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const output = new URL("dist/", root);
const preview = ["preview", "development"].includes(
  process.env.VERCEL_ENV ?? "",
);
const hasUrl = (text, expected) =>
  [...text.matchAll(/https?:\/\/[^<"\s]+/g)].some(
    ([url]) => url === expected,
  );

test("the standalone projects page is removed while the homepage projects section remains", async () => {
  await assert.rejects(access(new URL("projects.html", output)), { code: "ENOENT" });
  await assert.rejects(access(new URL("changelog.html", output)), { code: "ENOENT" });
  const html = await readFile(new URL("index.html", output), "utf8");
  assert.ok(html.includes('id="projects"'));
  assert.ok(html.includes('href="/#projects"'));
  const sitemap = await readFile(new URL("sitemap.xml", output), "utf8");
  assert.ok(!sitemap.includes("<loc>https://paryx.uk/projects</loc>"));
  assert.ok(!sitemap.includes("/changelog"));
});

test("production and preview builds preserve all pages and their indexing policy", async () => {
  for (const [page, canonical] of [
    ["index.html", "https://paryx.uk/"],
    ["privacy-policy.html", "https://paryx.uk/privacy-policy"],
    ["portfolio.html", "https://paryx.uk/portfolio"],
    ["pc-specs.html", "https://paryx.uk/pc-specs"],
  ]) {
    const html = await readFile(new URL(page, output), "utf8");
    assert.ok(
      hasUrl(html, canonical),
      `${page} canonical`,
    );
    assert.ok(
      html.includes(
        `name="robots" content="${preview ? "noindex, follow" : "index, follow"}"`,
      ),
      `${page} indexing`,
    );
    assert.ok(
      !html.includes("/src/main.ts"),
      `${page} must not serve TypeScript sources`,
    );
    for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"?#]+)"/g)) {
      await access(new URL(`.${match[1]}`, output));
    }
  }
  const robots = await readFile(new URL("robots.txt", output), "utf8");
  assert.ok(robots.includes(preview ? "Disallow: /" : "Allow: /"));
  if (!preview) assert.match(robots, /https:\/\/paryx\.uk\/sitemap\.xml(?:\s|$)/);
});

test("promotion retains public URLs, identity, privacy content, and the API source", async () => {
  const html = await readFile(new URL("index.html", output), "utf8");
  assert.ok(html.includes('class="site-header"'));
  assert.ok(html.includes('href="/privacy-policy"'));
  assert.ok(html.includes('id="projects"'));
  assert.ok(html.includes('id="about"'));
  assert.ok(!/galaxyCanvas|galaxyQuality|pixel-dust/.test(html));
  const sitemap = await readFile(new URL("sitemap.xml", output), "utf8");
  assert.ok(hasUrl(sitemap, "https://paryx.uk/privacy-policy"));
  assert.ok(hasUrl(sitemap, "https://paryx.uk/portfolio"));
  assert.ok(!sitemap.includes("vercel.app"));
  const privacy = await readFile(
    new URL("privacy-policy.html", output),
    "utf8",
  );
  assert.ok(privacy.includes("privacy@paryx.uk"));
  await access(new URL("public/assets/logo_white.svg", root));
  await access(new URL("public/assets/logo_black.svg", root));
  await access(fileURLToPath(new URL("api/discord-status.js", root)));
});
