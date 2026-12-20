import { getDb } from "~/db/client";
import type { Preferences } from "./settings";
import { estimateEditionSave, type EditionSaveSize } from "./size";

type Page = { body: string; headers: Headers };

// Only cache edition listings. Reading progress and bookmarks live on the
// device; the four validated preferences are the only personalisation here.
const pages = new Map<string, Page>();
const sizes = new Map<string, EditionSaveSize>();
let connection: ReturnType<typeof getDb> | undefined;
let revision = "";

function refresh(day: string) {
  const db = getDb();
  // total_changes sees this connection's writes; data_version sees external
  // commits (e.g. a CLI backfill). Neither reads article or comment bodies.
  const local = db.query<{ n: number }, []>("SELECT total_changes() AS n").get()!.n;
  const external = db.query<{ data_version: number }, []>("PRAGMA data_version").get()!
    .data_version;
  const next = `${day}:${local}:${external}`;
  if (db !== connection || next !== revision) {
    connection = db;
    revision = next;
    pages.clear();
    sizes.clear();
  }
}

function saveSize(date: string) {
  const cached = sizes.get(date);
  if (cached) return cached;
  const size = estimateEditionSave(date);
  sizes.set(date, size);
  return size;
}

export async function editionPage(
  path: string,
  day: string,
  prefs: Preferences,
  render: (size: typeof saveSize) => Response,
): Promise<Response> {
  refresh(day);
  const key = JSON.stringify([path, prefs]);
  const hit = pages.get(key);
  if (hit) {
    pages.delete(key);
    pages.set(key, hit);
    return new Response(hit.body, { headers: hit.headers });
  }

  const version = revision;
  const db = connection;
  const response = render(saveSize);
  if (!response.ok) return response;
  const headers = new Headers(response.headers);
  headers.append("Vary", "Cookie");
  const body = await response.text();
  // Another request may have invalidated this generation during rendering.
  if (db === connection && version === revision) {
    pages.set(key, { body, headers });
    if (pages.size > 32) pages.delete(pages.keys().next().value!);
  }
  return new Response(body, { headers });
}
