const siteHeaders = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'",
};

function response(body, type, status = 200, extra = {}) {
  return new Response(body, { status, headers: { ...siteHeaders, "Content-Type": type, ...extra } });
}

function json(data, status, extra) {
  return response(JSON.stringify(data), "application/json; charset=utf-8", status, extra);
}

const names = { agnese: "Agnese", paolo: "Paolo", michele: "Michele", ipad: "iPad" };
const sessionSeconds = 12 * 60 * 60;
const attemptWindow = 15 * 60;
const attemptLimit = 8;
const sessionCookie = "__Host-exteta";
const cookieFlags = "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=";
const nowSeconds = () => Math.floor(Date.now() / 1000);
const toHex = bytes => Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
const fromBase64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const digest = async value => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));

async function sessionHash(request, env) {
  if (!env.LOGIN_PASSWORD) return null;
  const token = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-exteta=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? toHex(await digest(token + ":" + env.LOGIN_PASSWORD)) : null;
}

async function account(request, env) {
  const hash = await sessionHash(request, env);
  if (!hash) return null;
  const row = await env.DB.prepare("SELECT username FROM login_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(hash, nowSeconds()).first();
  const id = row?.username;
  return Object.hasOwn(names, id) ? { id, name: names[id], isIpad: id === "ipad" } : null;
}

async function login(request, env) {
  if (!env.LOGIN_PASSWORD) return json({ error: "unavailable" }, 503);
  const input = await readJson(request);
  if (typeof input?.username !== "string" || input.username.length > 40 ||
      typeof input.password !== "string" || input.password.length > 128) return json({ error: "credentials" }, 401);
  const now = nowSeconds();
  const address = toHex(await digest((request.headers.get("CF-Connecting-IP") ?? "unknown") + ":" + env.LOGIN_PASSWORD));
  const rate = await env.DB.prepare(
    "INSERT INTO login_limits (address, expires_at, attempts) VALUES (?, ?, 1) ON CONFLICT(address) DO UPDATE SET attempts = CASE WHEN expires_at <= ? THEN 1 ELSE MIN(attempts + 1, ?) END, expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END RETURNING attempts, expires_at",
  ).bind(address, now + attemptWindow, now, attemptLimit + 1, now).first();
  if (rate.attempts > attemptLimit) {
    return json({ error: "rateLimited" }, 429, { "Retry-After": String(rate.expires_at - now) });
  }
  await env.DB.prepare("DELETE FROM login_limits WHERE expires_at <= ?").bind(now).run();
  const username = input.username.trim().toLowerCase();
  const [provided, expected] = await Promise.all([digest(input.password), digest(env.LOGIN_PASSWORD)]);
  const mismatch = provided.reduce((result, value, index) => result | (value ^ expected[index]), 0);
  if (mismatch || !Object.hasOwn(names, username)) return json({ error: "credentials" }, 401);
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = toHex(await digest(token + ":" + env.LOGIN_PASSWORD));
  await env.DB.prepare("DELETE FROM login_sessions WHERE expires_at <= ?").bind(now).run();
  await env.DB.prepare("INSERT INTO login_sessions (token_hash, username, expires_at) VALUES (?, ?, ?)")
    .bind(hash, username, now + sessionSeconds).run();
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie + "=" + token + cookieFlags + sessionSeconds });
}

function visitInput(body) {
  if (!body || !uuid.test(body.id) || body.consent !== true) return null;
  if (!Object.hasOwn(notices, body.lang) || notices[body.lang].hash !== body.noticeHash) return null;
  const fields = { name: 120, company: 120, host: 120, badge: 40, plate: 24 };
  const visit = {};
  for (const [key, max] of Object.entries(fields)) {
    if (typeof body[key] !== "string" || body[key].length > max) return null;
    visit[key] = body[key].trim();
  }
  if (!visit.name || !visit.company || !visit.host) return null;
  const { strokes } = body;
  if (!Array.isArray(strokes) || strokes.length === 0 || strokes.length > 80) return null;
  let count = 0;
  let hasLine = false;
  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || stroke.length === 0) return null;
    count += stroke.length;
    if (count > 4000) return null;
    for (const point of stroke) {
      if (!Array.isArray(point) || point.length !== 2 ||
          point.some(value => !Number.isInteger(value) || value < 0 || value > 1000)) return null;
      hasLine ||= point[0] !== stroke[0][0] || point[1] !== stroke[0][1];
    }
  }
  return hasLine ? visit : null;
}

async function readJson(request) {
  if (!request.headers.get("Content-Type")?.startsWith("application/json") || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let input = "";
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 65536) {
      await reader.cancel();
      return null;
    }
    input += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(input + decoder.decode());
  } catch {
    return null;
  }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noticeReady = () => Boolean(notices.it && notices.en);
const rome = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function romeParts(ms) {
  return Object.fromEntries(rome.formatToParts(ms).map(({ type, value }) => [type, value]));
}

function monthBoundary(year, month) {
  const utc = Date.UTC(year, month, 1);
  const local = romeParts(utc);
  return new Date(utc - (Number(local.hour) * 60 + Number(local.minute)) * 60000).toISOString();
}

function departureCandidates(localTime) {
  if (typeof localTime !== "string" || !/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localTime)) return [];
  const wallTime = Date.parse(localTime + ":00Z");
  if (!Number.isFinite(wallTime)) return [];
  // Rome is UTC+1 in winter and UTC+2 in summer. Both can match when clocks go back.
  return [60, 120].map(offset => wallTime - offset * 60000).filter(ms => {
    const { year, month, day, hour, minute } = romeParts(ms);
    return year + "-" + month + "-" + day + "T" + hour + ":" + minute === localTime;
  });
}

async function saveDeparture(request, env, user, id) {
  const input = request.body ? await readJson(request) : {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return json({ error: "departureInvalid" }, 400);
  const now = Date.now();
  const candidates = Object.hasOwn(input, "localTime") ? departureCandidates(input.localTime) : [now];
  if (!candidates.length) return json({ error: "departureInvalid" }, 400);
  const visit = await env.DB.prepare("SELECT arrived_at, departed_at FROM visits WHERE id = ?").bind(id).first();
  if (!visit) return json({ error: "missing" }, 404);
  if (visit.departed_at) return json({ departedAt: visit.departed_at });
  const arrived = Date.parse(visit.arrived_at);
  const arrivalMinute = Math.floor(arrived / 60000) * 60000;
  const selected = candidates.find(ms => ms >= arrivalMinute && ms <= now);
  if (selected === undefined) {
    return json({ error: candidates.every(ms => ms > now) ? "departureFuture" : "departureBeforeArrival" }, 400);
  }
  const timestamp = new Date(Math.max(selected, arrived)).toISOString();
  const row = await env.DB.prepare("UPDATE visits SET departed_at = COALESCE(departed_at, ?), departed_by = COALESCE(departed_by, ?) WHERE id = ? RETURNING departed_at")
    .bind(timestamp, user.id, id).first();
  return row ? json({ departedAt: row.departed_at }) : json({ error: "missing" }, 404);
}

async function route(request, env) {
  const url = new URL(request.url);
  const { pathname } = url;
  const { method } = request;
  if (method === "GET" && Object.hasOwn(assets, pathname)) {
    const [type, contents] = assets[pathname];
    return response(type === "image/png" ? fromBase64(contents) : contents, type);
  }
  if ((method === "POST" || method === "DELETE") && request.headers.get("Origin") !== url.origin) {
    return json({ error: "forbidden" }, 403);
  }
  if (pathname === "/api/login" && method === "POST") return login(request, env);
  if (pathname === "/api/logout" && method === "POST") {
    const hash = await sessionHash(request, env);
    if (hash) await env.DB.prepare("DELETE FROM login_sessions WHERE token_hash = ?").bind(hash).run();
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie + "=" + cookieFlags + "0" });
  }
  const user = await account(request, env);
  if (pathname === "/api/session" && method === "GET") {
    return json({
      user: user && { name: user.name, isIpad: user.isIpad },
      usable: Boolean(user && noticeReady()), notices: user ? notices : {},
    });
  }
  if (!user) return json({ error: "forbidden" }, 403);
  const document = pathname.match(/^\/informativa\/(it|en)\/([a-f0-9]{64})\.(pdf|png)$/);
  if (document && method === "GET") {
    const [, lang, hash, format] = document;
    const preview = format === "png";
    const file = (preview ? noticePreviews : noticeFiles)[hash];
    if (!file) return json({ error: "missing" }, 404);
    const bytes = fromBase64(file);
    if (preview) return response(bytes, "image/png");
    return response(bytes, "application/pdf", 200, { "Content-Disposition": 'inline; filename="informativa-' + lang + '.pdf"' });
  }

  if (pathname === "/api/visits" && method === "POST") {
    if (!noticeReady()) return json({ error: "pending" }, 409);
    const body = await readJson(request);
    const visit = visitInput(body);
    if (!visit) return json({ error: "invalid" }, 400);
    const now = new Date().toISOString();
    const result = await env.DB.prepare(
      "INSERT INTO visits (id, name, company, host, badge, plate, arrived_at, arrived_by, signature, consent_at, consent_text, notice_lang, notice_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
    ).bind(body.id, visit.name, visit.company, visit.host, visit.badge || null, visit.plate || null,
      now, user.id, JSON.stringify(body.strokes), now, notices[body.lang].consent, body.lang, body.noticeHash).run();
    if (result.meta.changes) return json({ arrivedAt: now }, 201);
    const saved = await env.DB.prepare("SELECT arrived_at FROM visits WHERE id = ? AND arrived_by = ?").bind(body.id, user.id).first();
    return saved ? json({ arrivedAt: saved.arrived_at }) : json({ error: "invalid" }, 409);
  }
  if (pathname === "/api/visits" && method === "GET") {
    const month = url.searchParams.get("month") ?? "";
    const filter = url.searchParams.get("status") ?? "all";
    const offset = Number(url.searchParams.get("offset") ?? 0);
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ||
        !["all", "present", "out"].includes(filter) ||
        !Number.isSafeInteger(offset) || offset < 0) return json({ error: "invalid" }, 400);
    const [year, number] = month.split("-").map(Number);
    const where = { all: "", present: " AND departed_at IS NULL", out: " AND departed_at IS NOT NULL" }[filter];
    const { results } = await env.DB.prepare(
      "SELECT id, name, company, host, badge, arrived_at, departed_at FROM visits WHERE arrived_at >= ? AND arrived_at < ?" + where +
      " ORDER BY arrived_at DESC, id DESC LIMIT 51 OFFSET ?",
    ).bind(monthBoundary(year, number - 1), monthBoundary(year, number), offset).all();
    return json({ visits: results.slice(0, 50), next: results.length > 50 ? offset + 50 : null });
  }
  const match = pathname.match(/^\/api\/visits\/([^/]+)(\/departure)?$/);
  if (match && uuid.test(match[1])) {
    const [, id, departure] = match;
    if (!departure && method === "DELETE") {
      await env.DB.prepare("DELETE FROM visits WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
    if (departure && method === "POST") return saveDeparture(request, env, user, id);
    if (!departure && method === "GET") {
      if (user.isIpad) return json({ error: "forbidden" }, 403);
      const row = await env.DB.prepare(
        "SELECT name, plate, signature, consent_at, consent_text, notice_lang, notice_hash FROM visits WHERE id = ?",
      ).bind(id).first();
      if (!row) return json({ error: "missing" }, 404);
      return json({
        ...row, signature: JSON.parse(row.signature),
        hasPdf: Object.hasOwn(noticeFiles, row.notice_hash),
        hasPreview: Object.hasOwn(noticePreviews, row.notice_hash),
      });
    }
  }
  return json({ error: "missing" }, 404);
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch {
      return json({ error: "unavailable" }, 503);
    }
  },
};
