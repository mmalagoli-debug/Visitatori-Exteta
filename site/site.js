const $ = id => document.getElementById(id);
const messages = {
  it: {
    location: "Reception · Brenna", logout: "Esci", title: "Registro visitatori", loading: "Caricamento…",
    newVisit: "Nuovo ingresso", register: "Registro accessi",
    formHelp: "Compila i dati della visita, consulta l’informativa e firma sullo schermo.",
    name: "Nome e cognome", company: "Azienda / ente", host: "Referente interno", badge: "N. badge",
    plate: "Targa", optional: "Facoltativo", privacy: "Informativa privacy e norme di sicurezza", pdf: "Apri informativa (PDF)",
    pending: "Registrazioni sospese in attesa delle informative in italiano e in inglese.",
    consent: "Dichiaro di aver preso visione dell’informativa privacy e delle norme di sicurezza.",
    signature: "Firma del visitatore", clear: "Cancella firma", signHelp: "Firma con il dito o con Apple Pencil.",
    submit: "Registra ingresso", listHelp: "Consulta le visite e registra l’uscita.", month: "Mese",
    status: "Stato", all: "Tutti", present: "Presenti", out: "Usciti", refresh: "Aggiorna", more: "Carica altre visite",
    close: "Chiudi", signIn: "Accedi", username: "Nome utente", password: "Password",
    credentials: "Nome utente o password errati.", rateLimited: "Troppi tentativi. Riprova tra qualche minuto.",
    unavailable: "Il servizio non è disponibile. Riprova tra poco.", invalid: "Controlla i dati e riprova.",
    forbidden: "Questa operazione richiede un account abilitato.", missing: "Visita non trovata.",
    signRequired: "Apponi la firma prima di registrare l’ingresso.", saved: "Ingresso registrato alle {time}.",
    departureSaved: "Uscita registrata alle {time}.", empty: "Nessuna visita per il filtro selezionato.",
    arrived: "Arrivo", departed: "Uscita", details: "Dettagli", checkOut: "Registra uscita",
    departureTime: "Data e ora di uscita", save: "Salva", cancel: "Annulla", arrivalAt: "Arrivo · {time}",
    departureInvalid: "Inserisci una data e un orario di uscita validi.",
    departureFuture: "L’orario di uscita deve essere già trascorso o coincidere con il minuto attuale.",
    departureBeforeArrival: "L’uscita deve essere successiva o coincidere con l’arrivo.",
    deleteVisit: "Elimina accesso", deleted: "Accesso eliminato.",
    deleteDescription: "Vuoi eliminare definitivamente l’accesso di {name} del {time}, inclusa la firma?",
    consentAt: "Presa visione registrata", noticeLanguage: "Lingua dell’informativa",
    it: "Italiano", en: "Inglese", none: "—", working: "Salvataggio…",
    downloadPdf: "Scarica il PDF", previewError: "Anteprima non disponibile. Puoi scaricare il PDF.",
  },
  en: {
    location: "Reception · Brenna", logout: "Sign out", title: "Visitor Log", loading: "Loading…",
    newVisit: "New check-in", register: "Visit log",
    formHelp: "Enter your visit details, read the privacy notice and sign on the screen.",
    name: "Full name", company: "Organization", host: "Point of Contact", badge: "Badge no.",
    plate: "License plate", optional: "Optional", privacy: "Privacy notice and safety regulations", pdf: "Open privacy notice (PDF)",
    pending: "Check-in is paused until the Italian and English privacy notices are available.",
    consent: "I acknowledge that I have read the privacy notice and safety regulations.",
    signature: "Visitor signature", clear: "Clear signature", signHelp: "Sign with your finger or Apple Pencil.",
    submit: "Check in", listHelp: "View visits and record departures.", month: "Month", status: "Status",
    all: "All", present: "On site", out: "Checked out", refresh: "Refresh", more: "Load more visits",
    close: "Close", signIn: "Sign in", username: "Username", password: "Password",
    credentials: "Incorrect username or password.", rateLimited: "Too many attempts. Please try again in a few minutes.",
    unavailable: "The service is unavailable. Please try again shortly.", invalid: "Check your details and try again.",
    forbidden: "This action requires an authorised account.", missing: "Visit not found.",
    signRequired: "Sign before checking in.", saved: "Checked in at {time}.",
    departureSaved: "Checked out at {time}.", empty: "No visits match this filter.",
    arrived: "Arrival", departed: "Departure", details: "Details", checkOut: "Check out",
    departureTime: "Departure date and time", save: "Save", cancel: "Cancel", arrivalAt: "Arrival · {time}",
    departureInvalid: "Enter a valid departure date and time.",
    departureFuture: "The departure time must be in the past or match the current minute.",
    departureBeforeArrival: "Departure must be at or after arrival.",
    deleteVisit: "Delete visit", deleted: "Visit deleted.",
    deleteDescription: "Permanently delete the visit by {name} on {time}, including the signature?",
    consentAt: "Acknowledgement recorded", noticeLanguage: "Notice language",
    it: "Italian", en: "English", none: "—", working: "Saving…",
    downloadPdf: "Download PDF", previewError: "Preview unavailable. You can download the PDF.",
  },
};

let language = "it";
let session;
let accessError = false;
let activeTab = "check-in";
let rows = [];
let next = null;
let currentDetail;
let checkoutVisit;
let savingDeparture = false;
let deleteVisit;
let deletingVisit = false;
let listRequest = 0;
let saving = false;
let signingIn = false;
let requestId;
const timezone = "Europe/Rome";
const t = (key, values = {}) => (messages[language][key] ?? messages[language].unavailable)
  .replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
const date = (value, options) => new Intl.DateTimeFormat(language, { timeZone: timezone, ...options }).format(new Date(value));
const time = value => date(value, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const stamp = value => date(value, { dateStyle: "short", timeStyle: "short", hourCycle: "h23" });
const localTimestamp = new Intl.DateTimeFormat("en-GB", {
  timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function localDateTime(value) {
  const { year, month, day, hour, minute } = Object.fromEntries(
    localTimestamp.formatToParts(value).map(({ type, value: part }) => [type, part]),
  );
  return year + "-" + month + "-" + day + "T" + hour + ":" + minute;
}
const make = (tag, value, className) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
};

function pdfPath(lang, hash) {
  return "/informativa/" + lang + "/" + hash + ".pdf";
}

function openNotice(event, lang, hash, hasPreview) {
  if (!hasPreview || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const image = $("notice-image");
  const title = t("privacy") + " · " + t(lang);
  $("preview-title").textContent = title;
  $("download-notice").href = pdfPath(lang, hash);
  $("preview-error").hidden = true;
  image.hidden = false;
  image.alt = title;
  image.src = "/informativa/" + lang + "/" + hash + ".png";
  $("notice-viewer").showModal();
  $("notice-viewer").scrollTop = 0;
}

$("notice-image").addEventListener("error", () => {
  $("notice-image").hidden = true;
  $("preview-error").hidden = false;
});

function showFeedback(id, key, isError = false, value) {
  const node = $(id);
  node.hidden = !key;
  node.classList.toggle("error", isError);
  node.textContent = key ? t(key, value ? { time: time(value) } : {}) : "";
}

async function api(url, payload, method = payload === undefined ? "GET" : "POST") {
  const response = await fetch(url, {
    method,
    ...(payload === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "unavailable");
  return body;
}

function updateSession() {
  const user = session?.user;
  const notice = session?.notices?.[language];
  $("access").hidden = Boolean(session);
  $("login").hidden = !session || Boolean(user);
  $("logout").hidden = !user;
  $("account").hidden = !user;
  $("account").textContent = user?.name || "";
  $("navigation").hidden = !user || user.isIpad;
  $("ipad-register").hidden = !user?.isIpad;
  $("ipad-register").textContent = t(activeTab === "register" ? "newVisit" : "register");
  if (!session) $("access").textContent = t(accessError ? "unavailable" : "loading");
  for (const link of document.querySelectorAll("[data-notice]")) {
    const lang = link.dataset.notice;
    const documentNotice = session?.notices?.[lang];
    link.hidden = !documentNotice;
    if (documentNotice) link.href = pdfPath(lang, documentNotice.hash);
  }
  $("consent-label").textContent = notice?.consent || t("consent");
  $("pending").hidden = Boolean(session?.usable);
  $("consent").disabled = !session?.usable;
  $("submit").disabled = saving || !session?.usable;
  $("submit").textContent = t(saving ? "working" : "submit");
}

function setLanguage(nextLanguage) {
  if (saving || language === nextLanguage) return;
  language = nextLanguage;
  showFeedback("login-status");
  $("consent").checked = false;
  showFeedback("form-status");
  showFeedback("list-status");
  translate();
}

function translate() {
  document.documentElement.lang = language;
  document.title = t("title") + " · Exteta";
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll("[data-lang]")) el.setAttribute("aria-pressed", el.dataset.lang === language);
  $("today").textContent = date(Date.now(), { dateStyle: "full" });
  updateSession();
  renderRows();
  if ($("detail").open && currentDetail) renderDetail(currentDetail);
}

function tab(which) {
  if (!session?.user) return;
  activeTab = which;
  const list = which === "register";
  $("new-tab").setAttribute("aria-pressed", !list);
  $("register-tab").setAttribute("aria-pressed", list);
  $("ipad-register").setAttribute("aria-controls", list ? "check-in" : "register");
  $("ipad-register").textContent = t(list ? "newVisit" : "register");
  $("check-in").hidden = list;
  $("register").hidden = !list;
  if (list) loadRows();
}

const canvas = $("signature");
const ctx = canvas.getContext("2d");
let strokes = [];
let pointer;
let points = 0;
let signed = false;

function draw() {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!width || !height) return;
  const scale = Math.min(devicePixelRatio || 1, 3);
  const pixelWidth = Math.round(width * scale);
  const pixelHeight = Math.round(height * scale);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = getComputedStyle(canvas).color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [first, ...rest] of strokes) {
    ctx.beginPath();
    ctx.moveTo(first[0] * width / 1000, first[1] * height / 1000);
    for (const [x, y] of rest) ctx.lineTo(x * width / 1000, y * height / 1000);
    ctx.stroke();
  }
}

function sample(event) {
  const rect = canvas.getBoundingClientRect();
  const toAxis = (pixel, start, size) => Math.round(Math.max(0, Math.min(1000, (pixel - start) / size * 1000)));
  return [toAxis(event.clientX, rect.left, rect.width), toAxis(event.clientY, rect.top, rect.height)];
}

canvas.addEventListener("pointerdown", event => {
  if (saving || pointer !== undefined || !event.isPrimary || event.button !== 0 || points >= 4000 || strokes.length >= 80) return;
  pointer = event.pointerId;
  canvas.setPointerCapture(pointer);
  strokes.push([sample(event)]);
  points++;
});

function extendStroke(event) {
  if (pointer !== event.pointerId || points >= 4000) return;
  const stroke = strokes.at(-1);
  const [x, y] = sample(event);
  const [px, py] = stroke.at(-1);
  if (x === px && y === py) return;
  signed = true;
  stroke.push([x, y]);
  points++;
  draw();
}
canvas.addEventListener("pointermove", extendStroke);
canvas.addEventListener("pointerup", event => {
  extendStroke(event);
  if (pointer === event.pointerId) pointer = undefined;
});
canvas.addEventListener("lostpointercapture", event => {
  if (pointer === event.pointerId) pointer = undefined;
});
new ResizeObserver(draw).observe(canvas);

function clearSignature() {
  strokes = [];
  points = 0;
  signed = false;
  if (pointer !== undefined) {
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = undefined;
  }
  draw();
}
$("clear").addEventListener("click", clearSignature);

$("visit-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (saving || !session?.usable) return;
  if (!signed || pointer !== undefined) {
    showFeedback("form-status", "signRequired", true);
    return;
  }
  const fields = Object.fromEntries(new FormData(event.currentTarget));
  const consent = $("consent").checked;
  requestId ??= crypto.randomUUID();
  const form = event.currentTarget;
  saving = true;
  $("visit-fields").disabled = true;
  updateSession();
  showFeedback("form-status");
  try {
    const data = await api("/api/visits", {
      ...fields, id: requestId, lang: language, strokes, consent, noticeHash: session.notices[language].hash,
    });
    form.reset();
    clearSignature();
    requestId = undefined;
    showFeedback("form-status", "saved", false, data.arrivedAt);
  } catch (error) {
    showFeedback("form-status", error.message, true);
  } finally {
    saving = false;
    $("visit-fields").disabled = false;
    updateSession();
  }
});

const monthPart = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone, year: "numeric", month: "2-digit" });
$("month").value = monthPart.format(new Date());
$("filters").addEventListener("submit", event => { event.preventDefault(); loadRows(); });
$("more").addEventListener("click", () => { if (next !== null) loadRows(next); });
async function loadRows(offset = 0) {
  const token = ++listRequest;
  $("more").disabled = true;
  showFeedback("list-status", "loading");
  try {
    const query = new URLSearchParams({ month: $("month").value, status: $("visit-status").value, offset });
    const result = await api("/api/visits?" + query);
    if (token !== listRequest) return;
    rows = offset ? [...new Map([...rows, ...result.visits].map(row => [row.id, row])).values()] : result.visits;
    next = result.next;
    renderRows();
    showFeedback("list-status");
    return true;
  } catch (error) {
    if (token === listRequest) showFeedback("list-status", error.message, true);
  } finally {
    if (token === listRequest) $("more").disabled = false;
  }
}

function renderRows() {
  const area = $("results");
  area.replaceChildren();
  $("more").hidden = next === null;
  if (!rows.length) {
    if (!$("register").hidden) area.append(make("p", t("empty"), "muted"));
    return;
  }
  const table = make("table");
  const head = table.createTHead().insertRow();
  for (const key of ["name", "host", "arrived", "departed", "status"]) {
    const heading = make("th", t(key));
    heading.scope = "col";
    head.append(heading);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    tr.insertCell().append(make("strong", row.name), make("small", row.company));
    const host = tr.insertCell();
    host.textContent = row.host;
    if (row.badge) host.append(make("small", t("badge") + " " + row.badge));
    tr.insertCell().textContent = stamp(row.arrived_at);
    const departure = tr.insertCell();
    if (row.departed_at) departure.textContent = stamp(row.departed_at);
    else departure.append(make("span", t("present"), "presence"));
    const actions = tr.insertCell();
    if (!session.user.isIpad) actions.append(action("details", () => showDetail(row.id)));
    if (!row.departed_at) actions.append(action("checkOut", () => openCheckout(row)));
    const remove = action("deleteVisit", () => openDelete(row));
    remove.classList.add("delete-action");
    actions.append(remove);
  }
  const wrapper = make("div", undefined, "table-wrap");
  wrapper.append(table);
  area.append(wrapper);
}

function action(label, callback) {
  const button = make("button", t(label), "secondary");
  button.type = "button";
  button.addEventListener("click", () => callback(button));
  return button;
}

function openCheckout(row) {
  checkoutVisit = row;
  $("checkout-visitor").textContent = row.name;
  $("checkout-arrival").textContent = t("arrivalAt", { time: stamp(row.arrived_at) });
  $("checkout-time").value = localDateTime(Date.now());
  showFeedback("checkout-status");
  $("checkout").showModal();
}

$("checkout-cancel").addEventListener("click", () => $("checkout").close());
$("checkout").addEventListener("cancel", event => { if (savingDeparture) event.preventDefault(); });
$("checkout-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!checkoutVisit || savingDeparture) return;
  const row = checkoutVisit;
  const input = $("checkout-time");
  const localTime = input.value;
  savingDeparture = true;
  input.disabled = $("checkout-cancel").disabled = $("checkout-save").disabled = true;
  showFeedback("checkout-status");
  try {
    const result = await api("/api/visits/" + row.id + "/departure", { localTime });
    row.departed_at = result.departedAt;
    $("checkout").close();
    if ($("visit-status").value === "present") rows = rows.filter(item => item.id !== row.id);
    renderRows();
    if (await loadRows()) showFeedback("list-status", "departureSaved", false, result.departedAt);
  } catch (error) {
    showFeedback("checkout-status", error.message, true);
  } finally {
    savingDeparture = false;
    input.disabled = $("checkout-cancel").disabled = $("checkout-save").disabled = false;
  }
});

async function showDetail(id) {
  try {
    currentDetail = await api("/api/visits/" + id);
    renderDetail(currentDetail);
    if (!$("detail").open) $("detail").showModal();
  } catch (error) {
    showFeedback("list-status", error.message, true);
  }
}

function openDelete(row) {
  deleteVisit = row;
  $("delete-description").textContent = t("deleteDescription", { name: row.name, time: stamp(row.arrived_at) });
  showFeedback("delete-status");
  $("delete-visit").showModal();
}

$("delete-cancel").addEventListener("click", () => $("delete-visit").close());
$("delete-visit").addEventListener("cancel", event => { if (deletingVisit) event.preventDefault(); });
$("delete-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!deleteVisit || deletingVisit) return;
  const { id } = deleteVisit;
  deletingVisit = true;
  $("delete-cancel").disabled = $("delete-confirm").disabled = true;
  showFeedback("delete-status");
  try {
    await api("/api/visits/" + id, undefined, "DELETE");
  } catch (error) {
    showFeedback("delete-status", error.message, true);
    return;
  } finally {
    deletingVisit = false;
    $("delete-cancel").disabled = $("delete-confirm").disabled = false;
  }
  $("delete-visit").close();
  rows = rows.filter(row => row.id !== id);
  renderRows();
  if (await loadRows()) showFeedback("list-status", "deleted");
});

function renderDetail(detail) {
  const content = $("detail-content");
  const list = make("dl");
  for (const [key, value] of [["plate", detail.plate || t("none")], ["consentAt", stamp(detail.consent_at)],
    ["privacy", detail.consent_text], ["noticeLanguage", t(detail.notice_lang)]]) {
    list.append(make("dt", t(key)), make("dd", value));
  }
  if (detail.hasPdf) {
    const link = make("a", t("pdf"));
    link.href = pdfPath(detail.notice_lang, detail.notice_hash);
    link.target = "_blank";
    link.rel = "noopener";
    link.addEventListener("click", event => openNotice(event, detail.notice_lang, detail.notice_hash, detail.hasPreview));
    list.lastChild.append(" ", link);
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 1000 300");
  svg.setAttribute("aria-label", t("signature"));
  svg.setAttribute("role", "img");
  for (const stroke of detail.signature) {
    const line = document.createElementNS(svg.namespaceURI, "polyline");
    line.setAttribute("points", stroke.map(([x, y]) => x + "," + y * .3).join(" "));
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "currentColor");
    line.setAttribute("stroke-width", "4");
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("stroke-linejoin", "round");
    svg.append(line);
  }
  content.replaceChildren(make("h2", detail.name), list, make("h3", t("signature")), svg);
}

for (const button of document.querySelectorAll("[data-lang]")) button.addEventListener("click", () => setLanguage(button.dataset.lang));
for (const link of document.querySelectorAll("[data-notice]")) {
  link.addEventListener("click", event => {
    const lang = link.dataset.notice;
    const notice = session?.notices?.[lang];
    if (!notice) return;
    setLanguage(lang);
    openNotice(event, lang, notice.hash, notice.hasPreview);
  });
}
$("new-tab").addEventListener("click", () => tab("check-in"));
$("register-tab").addEventListener("click", () => tab("register"));
$("ipad-register").addEventListener("click", () => tab(activeTab === "register" ? "check-in" : "register"));
$("login-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (signingIn) return;
  const form = event.currentTarget;
  const submit = form.querySelector("button");
  const credentials = Object.fromEntries(new FormData(form));
  signingIn = true;
  submit.disabled = true;
  showFeedback("login-status");
  try {
    await api("/api/login", credentials);
    form.reset();
    await loadSession();
  } catch (error) {
    form.elements.password.value = "";
    showFeedback("login-status", error.message, true);
  } finally {
    signingIn = false;
    submit.disabled = false;
  }
});
$("logout").addEventListener("click", async () => {
  const button = $("logout");
  button.disabled = true;
  try {
    await api("/api/logout", {});
    location.replace("/");
  } catch {
    button.disabled = false;
    $("access").hidden = false;
    $("access").textContent = t("unavailable");
  }
});
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });

async function loadSession() {
  session = await api("/api/session");
  updateSession();
  tab("check-in");
}

translate();
try {
  await loadSession();
} catch {
  accessError = true;
  updateSession();
}
