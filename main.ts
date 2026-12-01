// boost-x-daily-20261201-0600 — entry program (Node 22, standard library only).
//
// The entry is the X posts themselves: up to four posts from one public
// account (@anyepajah), each quoting or directly replying to a different
// one of make.fun's newest posts on x.com/makefunai (pool floor:
// https://x.com/makefunai/status/2127044154693984262), each carrying
// make.fun (or @makefunai) and one of our play codes in its own words.
// POSTS.json at the repository root names those posts; this program only
// checks the list and copies it to $MAKEFUN_OUTPUT_DIR/POSTS.json.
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
const POSTS_FILE = "POSTS.json";
const LIMIT_BYTES = 16384;
const MAX_COUNT = 4;
const MIN_COUNT = 1;

const HOSTS = new Set(["x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]);

function die(reason: string): never {
  console.error(`POSTS.json invalid: ${reason}`);
  process.exit(1);
}

function splitPath(url: URL): string[] {
  return url.pathname.split("/").filter((part) => part.length > 0);
}

function postIdOf(raw: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (!HOSTS.has(parsed.hostname.toLowerCase())) return null;
  const parts = splitPath(parsed);
  // /<handle>/status/<id> or /i/web/status/<id>
  if (parts.length === 3 && parts[1] === "status" && /^\d{18,19}$/.test(parts[2])) {
    return parts[2];
  }
  if (parts.length === 4 && parts[0] === "i" && parts[1] === "web" && parts[2] === "status" && /^\d{18,19}$/.test(parts[3])) {
    return parts[3];
  }
  return null;
}

function handleOf(raw: string): string | null {
  const parsed = new URL(raw);
  const parts = splitPath(parsed);
  if (parts.length === 3 && parts[1] === "status") return parts[0].toLowerCase();
  return null; // /i/web/status/<id> carries no handle
}

function loadList(): string[] {
  const path = join(BOT_DIR, POSTS_FILE);
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (err) {
    die(`could not be read from ${BOT_DIR} (${(err as Error).message})`);
  }
  if (bytes!.length > LIMIT_BYTES) {
    die(`is ${bytes!.length} bytes, over the ${LIMIT_BYTES} byte limit`);
  }
  let data: unknown;
  try {
    data = JSON.parse(bytes!.toString("utf8"));
  } catch (err) {
    die(`is not valid JSON (${(err as Error).message})`);
  }
  const posts = (data as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    die(`must be an object {"posts": [...]}, got no list`);
  }
  if (posts.length < MIN_COUNT || posts.length > MAX_COUNT) {
    die(`must list ${MIN_COUNT} to ${MAX_COUNT} posts, got ${posts.length}`);
  }
  const ids = new Set<string>();
  const handles = new Set<string>();
  for (const entry of posts) {
    if (typeof entry !== "string") {
      die(`not an X post address: ${String(entry)}`);
    }
    const id = postIdOf(entry);
    if (id === null) {
      die(`not an X post address with an 18-19 digit id: ${entry}`);
    }
    if (ids.has(id)) {
      die(`post listed twice: ${entry}`);
    }
    ids.add(id);
    const handle = handleOf(entry);
    if (handle !== null) handles.add(handle);
  }
  if (handles.size > 1) {
    die(`posts must all be from one X account, got: ${[...handles].join(", ")}`);
  }
  return posts as string[];
}

function main(): void {
  const posts = loadList();
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyFileSync(join(BOT_DIR, POSTS_FILE), join(OUTPUT_DIR, POSTS_FILE));
  const ids = posts.map((entry) => postIdOf(entry)).join(", ");
  console.log(`wrote ${join(OUTPUT_DIR, POSTS_FILE)} (${posts.length} post${posts.length > 1 ? "s" : ""}): ${ids}`);
}

main();
