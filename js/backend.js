// =====================================================================
//  Story backend (Supabase). Plain fetch calls, no library.
//
//  Visitors:  read approved stories, submit a new story (it waits for approval),
//             and change or withdraw their own submission with the secret
//             "edit key" kept on their device.
//  Admins:    sign in, then list / create / edit / approve / reject / delete.
//
//  What each role may do is enforced by the database itself (see backend/schema.sql),
//  so the public key in js/stories.js is safe to publish.
// =====================================================================
import { CAMPAIGN, CHAPTERS } from "./stories.js?v=20261202a";

const cfg = CAMPAIGN.backend || {};
export const backendOn = !!(cfg.url && cfg.anonKey);
const base = backendOn ? cfg.url.replace(/\/+$/, "") : "";
const PUBLIC_COLS = "id,chapter,name,role,quote,look,scene,sort,source,created_at";

async function call(path, { method = "GET", body, token, headers = {}, timeout = 8000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(base + path, {
      method,
      signal: ctrl.signal,
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${token || cfg.anonKey}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      const err = new Error((data && (data.message || data.msg || data.error_description || data.error)) || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- shape of a story row <-> story object ---------- */
const chapterIds = new Set(CHAPTERS.map((c) => c.id));
const isHexColor = (c) => typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c);
export function rowToStory(r) {
  if (!r || typeof r.id !== "string" || !chapterIds.has(r.chapter)) return null;
  return {
    id: r.id,
    chapter: r.chapter,
    name: String(r.name || "").slice(0, 60),
    role: String(r.role || "").slice(0, 80),
    quote: String(r.quote || "").slice(0, 200),
    look: r.look && typeof r.look === "object" ? r.look : {},
    scene: Array.isArray(r.scene) && r.scene.length === 2 && r.scene.every(isHexColor) ? r.scene : ["#0070AD", "#0b1530"],
    sort: Number.isFinite(r.sort) ? r.sort : 0,
    source: r.source || "visitor",
    status: r.status,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}
const storyToRow = (s) => ({
  chapter: s.chapter, name: s.name, role: s.role || "", quote: s.quote,
  look: s.look || {}, scene: s.scene || ["#0070AD", "#0b1530"],
});

/* ---------- visitors ---------- */
// Approved stories for the shared map. Returns null if the backend is off or unreachable.
export async function fetchApproved(timeout = 3500) {
  if (!backendOn) return null;
  try {
    const rows = await call(`/rest/v1/stories?select=${PUBLIC_COLS}&order=sort.asc,created_at.asc`, { timeout });
    return Array.isArray(rows) ? rows.map(rowToStory).filter(Boolean) : null;
  } catch {
    return null;
  }
}
export const newEditKey = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)) + "-" + Math.random().toString(36).slice(2);

export async function submitStory(story, editKey) {
  if (!backendOn) return false;
  await call("/rest/v1/stories", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: { id: story.id, edit_key: editKey, ...storyToRow(story) },
  });
  return true;
}
// Changing your story sends it back for approval.
export async function updateMyStory(story, editKey) {
  if (!backendOn) return false;
  await call(`/rest/v1/stories?id=eq.${encodeURIComponent(story.id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal", "x-edit-key": editKey },
    body: storyToRow(story),
  });
  return true;
}
export async function deleteMyStory(id, editKey) {
  if (!backendOn) return false;
  await call(`/rest/v1/stories?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { Prefer: "return=minimal", "x-edit-key": editKey },
  });
  return true;
}

/* ---------- admins ---------- */
export async function signIn(email, password) {
  return call("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
}
export async function refreshSession(refresh_token) {
  return call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token } });
}
export async function signOut(token) {
  try { await call("/auth/v1/logout", { method: "POST", token }); } catch {}
}
export async function adminList(token) {
  const rows = await call("/rest/v1/stories?select=*&order=created_at.desc", { token });
  return (rows || []).map(rowToStory).filter(Boolean);
}
export async function adminCreate(token, story) {
  const rows = await call("/rest/v1/stories", {
    method: "POST", token, headers: { Prefer: "return=representation" },
    body: { ...storyToRow(story), status: story.status || "approved", sort: story.sort || 0, source: "campaign" },
  });
  return rowToStory(rows?.[0]);
}
export async function adminUpdate(token, id, fields) {
  const rows = await call(`/rest/v1/stories?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH", token, headers: { Prefer: "return=representation" }, body: fields,
  });
  if (!rows || !rows.length) { const e = new Error("You don't have permission to change stories. Is this account listed as an admin?"); e.status = 403; throw e; }
  return rowToStory(rows[0]);
}
export async function adminDelete(token, id) {
  await call(`/rest/v1/stories?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", token, headers: { Prefer: "return=minimal" } });
}
