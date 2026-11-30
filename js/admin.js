// #MadeRealHere story admin: sign in, then review, approve, edit, create and delete stories.
import { CHAPTERS } from "./stories.js?v=20261202b";
import { avatarSVG, avatarImage, AVATAR_OPTIONS as O } from "./avatar.js?v=20261202b";
import { drawStoryCard, CARD_BASE_W, CARD_BASE_H } from "./card.js?v=20261202b";
import { backendOn, signIn, refreshSession, signOut, adminList, adminCreate, adminUpdate, adminDelete } from "./backend.js?v=20261202b";

const $ = (s) => document.querySelector(s);
const chapterTitle = (id) => CHAPTERS.find((c) => c.id === id)?.title || id;
const chapterRank = (id) => CHAPTERS.findIndex((c) => c.id === id);
const STATUS_LABEL = { pending: "Waiting", approved: "On the map", rejected: "Rejected" };

/* ---------- small helpers ---------- */
function rich(el, text) {
  el.textContent = "";
  String(text).split(/(\*[^*]+\*)/).forEach((part) => {
    if (!part) return;
    if (part.startsWith("*") && part.endsWith("*")) {
      const s = document.createElement("span"); s.className = "hl"; s.textContent = part.slice(1, -1); el.appendChild(s);
    } else el.appendChild(document.createTextNode(part));
  });
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
let toastTimer;
function toast(t) { const x = $("#toast"); x.textContent = t; x.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => x.classList.remove("show"), 2800); }
const fmtDate = (d) => { try { return new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); } catch { return ""; } };

/* ---------- session (kept for this browser tab only) ---------- */
const SESSION_KEY = "mrh.admin.session";
let session = null;
try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch {}
function saveSession(s) {
  session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Date.now() + (s.expires_in || 3600) * 1000 - 60000, email: s.user?.email || session?.email || "" } : null;
  try { s ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)) : sessionStorage.removeItem(SESSION_KEY); } catch {}
}
async function token() {
  if (!session) throw Object.assign(new Error("Signed out"), { status: 401 });
  if (Date.now() > session.expires_at) saveSession(await refreshSession(session.refresh_token));
  return session.access_token;
}
// run an admin request; if the session ran out, refresh once, else go back to sign in
async function authed(fn) {
  try { return await fn(await token()); }
  catch (e) {
    if (e.status === 401 && session) {
      try { saveSession(await refreshSession(session.refresh_token)); return await fn(session.access_token); }
      catch { saveSession(null); show("login"); toast("Please sign in again"); throw e; }
    }
    throw e;
  }
}

/* ---------- screens ---------- */
function show(which) {
  $("#setup").hidden = which !== "setup";
  $("#login").hidden = which !== "login";
  $("#app").hidden = which !== "app";
  if (which === "login") setTimeout(() => $("#login-email").focus(), 50);
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#login-email").value.trim(), password = $("#login-password").value;
  const err = $("#login-error");
  err.hidden = true;
  if (!email || !password) { err.textContent = "Enter your email and password."; err.hidden = false; return; }
  const btn = $("#login-submit");
  btn.disabled = true; btn.textContent = "Signing in…";
  try {
    saveSession(await signIn(email, password));
    $("#login-password").value = "";
    await enter();
  } catch (ex) {
    err.textContent = ex.status === 400 || ex.status === 401 ? "That email and password don't match an admin account." : `Couldn't sign in: ${ex.message}`;
    err.hidden = false;
  } finally { btn.disabled = false; btn.textContent = "Sign in"; }
});
$("#sign-out").addEventListener("click", async () => {
  const t = session?.access_token;
  saveSession(null);
  show("login");
  if (t) signOut(t);
});

/* ---------- list ---------- */
let stories = [];
const view = { status: "pending", chapter: "", q: "" };

async function enter() {
  show("app");
  $("#who").textContent = session?.email || "";
  await load();
}
async function load() {
  $("#list-status").textContent = "Loading stories…";
  try {
    stories = await authed(adminList);
    $("#list-status").textContent = "";
    render();
  } catch (e) {
    if (e.status !== 401) $("#list-status").textContent = `Couldn't load stories: ${e.message}`;
  }
}

function render() {
  const counts = { pending: 0, approved: 0, rejected: 0, all: stories.length };
  stories.forEach((s) => (counts[s.status] = (counts[s.status] || 0) + 1));
  document.querySelectorAll("[data-count]").forEach((c) => (c.textContent = counts[c.dataset.count] || 0));
  const q = view.q.toLowerCase();
  const shown = stories
    .filter((s) => view.status === "all" || s.status === view.status)
    .filter((s) => !view.chapter || s.chapter === view.chapter)
    .filter((s) => !q || `${s.name} ${s.role} ${s.quote}`.toLowerCase().includes(q))
    .sort((a, b) => view.status === "approved"
      ? chapterRank(a.chapter) - chapterRank(b.chapter) || a.sort - b.sort
      : String(b.created_at).localeCompare(String(a.created_at)));
  const list = $("#list");
  list.textContent = "";
  if (!shown.length) {
    const msg = { pending: "No stories waiting. New submissions from visitors appear here.", approved: "Nothing on the map yet.", rejected: "No rejected stories.", all: "No stories yet." }[view.status];
    list.appendChild(el("div", "empty", q || view.chapter ? "No stories match these filters." : msg));
    return;
  }
  shown.forEach((s) => list.appendChild(item(s)));
}

function item(s) {
  const card = el("article", "item");
  const top = el("div", "item-top");
  const face = el("div", "face");
  face.innerHTML = avatarSVG(s.look);
  face.style.background = `linear-gradient(160deg, ${s.scene[0]}, ${s.scene[1]})`;
  const who = el("div", "who-text");
  who.append(el("h3", null, s.name), el("p", null, s.role || "No role given"));
  const chips = el("div", "chips");
  chips.append(el("span", `chip ${s.status}`, STATUS_LABEL[s.status] || s.status), el("span", "chip", chapterTitle(s.chapter)));
  if (s.source === "visitor") chips.append(el("span", "chip", "Visitor"));
  who.append(chips);
  top.append(face, who);
  const quote = el("blockquote");
  rich(quote, s.quote);
  const meta = el("div", "meta", `${s.source === "visitor" ? "Sent" : "Added"} ${fmtDate(s.created_at)}${s.updated_at && s.updated_at !== s.created_at ? ` · changed ${fmtDate(s.updated_at)}` : ""}`);
  const actions = el("div", "actions");
  const btn = (label, cls, fn) => { const b = el("button", `btn btn-sm ${cls}`, label); b.type = "button"; b.addEventListener("click", () => fn(b)); actions.appendChild(b); };
  if (s.status !== "approved") btn("Approve", "btn-primary", (b) => setStatus(s, "approved", b));
  if (s.status === "pending") btn("Reject", "btn-ghost btn-danger", (b) => setStatus(s, "rejected", b));
  if (s.status === "approved") btn("Take off the map", "btn-ghost", (b) => setStatus(s, "pending", b));
  btn("Edit", "btn-ghost", () => openEditor(s));
  btn("Delete", "btn-ghost btn-danger", () => remove(s));
  card.append(top, quote, meta, actions);
  return card;
}

async function setStatus(s, status, b) {
  b.disabled = true;
  try {
    const updated = await authed((t) => adminUpdate(t, s.id, { status }));
    Object.assign(s, updated);
    render();
    toast(status === "approved" ? `${s.name} is now on the map` : status === "rejected" ? `${s.name}'s story was rejected` : `${s.name} was taken off the map`);
  } catch (e) { b.disabled = false; if (e.status !== 401) toast(e.message); }
}
async function remove(s) {
  if (!confirm(`Delete ${s.name}'s story for good? This can't be undone.`)) return false;
  try {
    await authed((t) => adminDelete(t, s.id));
    stories = stories.filter((x) => x.id !== s.id);
    render();
    toast(`${s.name}'s story was deleted`);
    return true;
  } catch (e) { if (e.status !== 401) toast(e.message); return false; }
}

document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
  view.status = t.dataset.status;
  document.querySelectorAll(".tab").forEach((x) => x.setAttribute("aria-selected", String(x === t)));
  render();
}));
CHAPTERS.forEach((c) => { const o = el("option", null, c.title); o.value = c.id; $("#f-chapter").appendChild(o); });
$("#f-chapter").addEventListener("change", (e) => { view.chapter = e.target.value; render(); });
$("#f-search").addEventListener("input", (e) => { view.q = e.target.value.trim(); render(); });

/* ---------- editor ---------- */
let editing = null; // story being edited, or null for a new one
let draft = null;
const ed = (id) => $("#ed-" + id);

function options(sel, list, value) {
  sel.textContent = "";
  list.forEach(([v, label]) => { const o = el("option", null, label); o.value = v; o.selected = v === value; sel.appendChild(o); });
}
function swatches(box, colors, get, set) {
  box.textContent = "";
  colors.forEach((c) => {
    const b = el("button", "swatch"); b.type = "button"; b.style.background = c; b.setAttribute("aria-label", c);
    b.setAttribute("aria-pressed", String(get() === c));
    b.addEventListener("click", () => { set(c); box.querySelectorAll(".swatch").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); preview(); });
    box.appendChild(b);
  });
}
CHAPTERS.forEach((c) => { const o = el("option", null, c.title); o.value = c.id; ed("chapter").appendChild(o); });
O.extras.concat([["smile", "Big smile"]]).forEach(([k, label]) => {
  const l = el("label"); const i = el("input"); i.type = "checkbox"; i.id = "ed-x-" + k;
  i.addEventListener("change", () => { if (k === "smile") draft.look.smile = i.checked ? "big" : "soft"; else draft.look[k] = i.checked; preview(); });
  l.append(i, " " + label); ed("extras").appendChild(l);
});

function fill() {
  const L = draft.look;
  ed("name").value = draft.name; ed("role").value = draft.role; ed("quote").value = draft.quote;
  ed("chapter").value = draft.chapter; ed("status").value = draft.status; ed("sort").value = draft.sort || 0;
  ed("scene0").value = draft.scene[0]; ed("scene1").value = draft.scene[1];
  options(ed("hair"), O.hair, L.hair || "short");
  options(ed("beard"), O.beard, L.beard || "none");
  options(ed("outfit"), O.outfit, L.outfit?.type || "tshirt");
  options(ed("glasses"), O.glasses, L.glasses?.shape || "none");
  options(ed("earrings"), O.earrings, L.earrings?.style || "none");
  options(ed("headwear"), O.headwear, L.headwear?.type || "none");
  ed("headwear-colors").hidden = !L.headwear;
  swatches(ed("skin"), O.skin, () => draft.look.skin, (c) => (draft.look.skin = c));
  swatches(ed("haircolor"), O.hairColor, () => draft.look.hairColor, (c) => (draft.look.hairColor = c));
  swatches(ed("outfitcolor"), O.outfitColor, () => draft.look.outfit.color, (c) => (draft.look.outfit.color = c));
  swatches(ed("headwearcolor"), O.headwearColor, () => draft.look.headwear?.color, (c) => { if (draft.look.headwear) draft.look.headwear.color = c; });
  O.extras.forEach(([k]) => (ed("x-" + k).checked = !!L[k]));
  ed("x-smile").checked = L.smile === "big";
}
const OUTFIT_ACCENTS = {
  saree: { accent: "#6b1f2e", accent2: "#c9a24a" }, "kurta-dupatta": { accent: "#147c8a", accent2: "#c9a24a" },
  blazer: { accent: "#f4f4f4" }, kurta: { accent2: "#c9a24a" },
};
const bind = (id, fn) => ed(id).addEventListener("input", (e) => { fn(e.target.value); preview(); });
bind("name", (v) => (draft.name = v));
bind("role", (v) => (draft.role = v));
bind("quote", (v) => (draft.quote = v));
bind("chapter", (v) => (draft.chapter = v));
bind("status", (v) => (draft.status = v));
bind("sort", (v) => (draft.sort = parseInt(v, 10) || 0));
bind("scene0", (v) => (draft.scene[0] = v));
bind("scene1", (v) => (draft.scene[1] = v));
bind("hair", (v) => (draft.look.hair = v));
bind("beard", (v) => (draft.look.beard = v));
bind("outfit", (v) => { draft.look.outfit = { type: v, color: draft.look.outfit?.color || O.outfitColor[0], ...(OUTFIT_ACCENTS[v] || {}) }; });
bind("glasses", (v) => (draft.look.glasses = v === "none" ? null : { shape: v, color: draft.look.glasses?.color || "#1b1b1b" }));
bind("earrings", (v) => (draft.look.earrings = v === "none" ? null : { style: v, color: draft.look.earrings?.color || "#d4a537" }));
bind("headwear", (v) => {
  draft.look.headwear = v === "none" ? null : { type: v, color: draft.look.headwear?.color || O.headwearColor[0] };
  ed("headwear-colors").hidden = !draft.look.headwear;
  swatches(ed("headwearcolor"), O.headwearColor, () => draft.look.headwear?.color, (c) => { if (draft.look.headwear) draft.look.headwear.color = c; });
});

let previewTimer;
function preview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    const c = ed("preview");
    c.width = CARD_BASE_W; c.height = CARD_BASE_H;
    const s = { ...draft, name: draft.name || "Name", role: draft.role || "Role", quote: quoteText(draft.quote) || "“Their quote”" };
    drawStoryCard(c.getContext("2d"), s, { pillar: chapterTitle(s.chapter), avatar: await avatarImage(s.look) });
  }, 60);
}
// keep the curly quote marks the cards use
function quoteText(q) {
  const t = String(q || "").trim();
  if (!t) return "";
  return /^[“"]/.test(t) ? t : `“${t.replace(/[”"]$/, "")}”`;
}

function openEditor(s) {
  editing = s || null;
  draft = s
    ? { name: s.name, role: s.role, quote: s.quote, chapter: s.chapter, status: s.status, sort: s.sort, scene: [...s.scene], look: JSON.parse(JSON.stringify(s.look || {})) }
    : { name: "", role: "", quote: "", chapter: view.chapter || CHAPTERS[0].id, status: "approved", sort: 0, scene: ["#0070AD", "#0b1530"],
        look: { skin: O.skin[3], hair: "short", hairColor: O.hairColor[0], beard: "none", outfit: { type: "tshirt", color: O.outfitColor[0] }, smile: "soft" } };
  draft.look.outfit = draft.look.outfit || { type: "tshirt", color: O.outfitColor[0] };
  ed("title").textContent = s ? `Edit ${s.name}'s story` : "New story";
  ed("save").textContent = s ? "Save changes" : "Add story";
  ed("delete").hidden = !s;
  ed("error").hidden = true;
  fill();
  preview();
  $("#editor").hidden = false;
  ed("name").focus();
}
function closeEditor() { $("#editor").hidden = true; editing = null; }
$("#new-story").addEventListener("click", () => openEditor(null));
document.querySelectorAll("[data-cancel]").forEach((b) => b.addEventListener("click", closeEditor));
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#editor").hidden) closeEditor(); });
ed("delete").addEventListener("click", async () => { if (editing && (await remove(editing))) closeEditor(); });

ed("shuffle").addEventListener("click", () => {
  const pick = (l) => l[Math.floor(Math.random() * l.length)], chance = (p) => Math.random() < p;
  const hair = pick(O.hair)[0], longish = /long|shoulder|bun|ponytail|braid|pixie|locs/.test(hair), outfit = pick(O.outfit)[0];
  draft.look = {
    skin: pick(O.skin), hair, hairColor: chance(0.8) ? pick(O.hairColor.slice(0, 4)) : pick(O.hairColor),
    beard: !longish && chance(0.45) ? pick(O.beard.slice(1))[0] : "none",
    glasses: chance(0.3) ? { shape: pick(O.glasses.slice(1))[0], color: pick(["#1b1b1b", "#7a4a2a", "#c4232b"]) } : null,
    earrings: chance(longish ? 0.5 : 0.12) ? { style: pick(O.earrings.slice(1))[0], color: "#d4a537" } : null,
    headwear: null, outfit: { type: outfit, color: pick(O.outfitColor), ...(OUTFIT_ACCENTS[outfit] || {}) },
    smile: chance(0.5) ? "big" : "soft",
  };
  fill(); preview();
});

$("#ed-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = ed("error");
  err.hidden = true;
  const quote = quoteText(draft.quote);
  if (!draft.name.trim() || !quote) { err.textContent = "Add a name and a quote."; err.hidden = false; return; }
  const fields = {
    name: draft.name.trim(), role: draft.role.trim(), quote, chapter: draft.chapter, status: draft.status,
    sort: draft.sort || 0, scene: draft.scene, look: draft.look,
  };
  const save = ed("save");
  save.disabled = true;
  try {
    if (editing) {
      const updated = await authed((t) => adminUpdate(t, editing.id, fields));
      Object.assign(editing, updated);
      toast("Changes saved");
    } else {
      const created = await authed((t) => adminCreate(t, fields));
      if (created) stories.unshift(created);
      toast(fields.status === "approved" ? `${fields.name} is now on the map` : "Story added");
    }
    closeEditor();
    render();
  } catch (ex) {
    if (ex.status !== 401) { err.textContent = `Couldn't save: ${ex.message}`; err.hidden = false; }
  } finally { save.disabled = false; }
});

/* ---------- start ---------- */
if (!backendOn) show("setup");
else if (session) enter().catch(() => show("login"));
else show("login");
