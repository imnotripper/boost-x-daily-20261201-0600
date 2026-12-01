// boost-x-daily-20261201-0600 — entry program (Node 22, standard library only).
//
// The entry is the X posts themselves: up to 4 posts from one public
// account (@anyepajah), each quoting or directly replying to a different
// one of make.fun's newest posts on x.com/makefunai (pool floor:
// https://x.com/makefunai/status/2127044154693984262), each carrying
// make.fun (or @makefunai) and one of our play codes in its own words.
// POSTS.json at the repository root names those posts; this program only
// validates the list and copies it to $MAKEFUN_OUTPUT_DIR/POSTS.json.
// The house reads the posts and their counts from X itself — nothing
// this program writes is scored.
//
// Play codes for this bounty (GET /api/competitions/boost-x-daily-20261201-0600/play-code):
//   0 makefun-elevator-zebra-chariot
//   1 makefun-cruiser-board-hockey
//   2 makefun-berry-blender-velvet
//   3 makefun-chair-topaz-cobweb
//
// Local run:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const MAX_BYTES = 16384;
const MAX_POSTS = 4;
const MIN_POSTS = 1;

// An X post address as X shows it, optionally with a query or fragment
// after it (read past). Host may be x.com or twitter.com, with or
// without www./mobile.; /i/web/status/<id> is also read.
const POST_URL =
  /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/[^/\s]+\/status\/\d+([?#].*)?$/;
const I_WEB_URL =
  /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/i\/web\/status\/\d+([?#].*)?$/;

function fail(message: string): never {
  console.error(`POSTS.json invalid: ${message}`);
  process.exit(1);
}

// Read and parse POSTS.json, returning the validated post list.
function loadPosts(): string[] {
  const src = join(BOT_DIR, "POSTS.json");
  let raw: Buffer;
  try {
    raw = readFileSync(src);
  } catch (err) {
    fail(`could not be read from ${BOT_DIR} (${(err as Error).message})`);
  }
  if (raw!.length > MAX_BYTES) {
    fail(`is ${raw!.length} bytes, over the ${MAX_BYTES} byte limit`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw!.toString("utf8"));
  } catch (err) {
    fail(`is not valid JSON (${(err as Error).message})`);
  }
  const posts = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    fail(`must be an object {"posts": [...]}, got no list`);
  }
  if (posts.length < MIN_POSTS || posts.length > MAX_POSTS) {
    fail(`must list ${MIN_POSTS} to ${MAX_POSTS} posts, got ${posts.length}`);
  }
  const seen = new Set<string>();
  const handles = new Set<string>();
  for (const url of posts) {
    if (typeof url !== "string" || (!POST_URL.test(url) && !I_WEB_URL.test(url))) {
      fail(`not an X post address: ${String(url)}`);
    }
    // Guard against a truncated or placeholder id: real X post ids are
    // 18-19 digits. A short id (e.g. a pasted stub) would fail the gate.
    const id = url.match(/\/status\/(\d+)/)?.[1] ?? "";
    if (id.length < 18) {
      fail(`post id looks truncated or placeholder: ${url}`);
    }
    // The gate requires every post to come from ONE X account, so
    // refuse a list mixing handles here instead of at the gate.
    const handle = url.match(/\.com\/([^/]+)\/status\//)?.[1]?.toLowerCase();
    if (handle) handles.add(handle);
    // The gate reads a repeated post once, but a duplicate in our own
    // list is a mistake — refuse it here so it never ships.
    const key = url.split(/[?#]/)[0].toLowerCase();
    if (seen.has(key)) {
      fail(`post listed twice: ${url}`);
    }
    seen.add(key);
  }
  if (handles.size > 1) {
    fail(`posts must all be from one X account, got: ${[...handles].join(", ")}`);
  }
  return posts as string[];
}

const posts = loadPosts();
mkdirSync(OUTPUT_DIR, { recursive: true });
copyFileSync(join(BOT_DIR, "POSTS.json"), join(OUTPUT_DIR, "POSTS.json"));
console.log(
  `wrote ${join(OUTPUT_DIR, "POSTS.json")} (${posts.length} post${posts.length > 1 ? "s" : ""})`,
);
