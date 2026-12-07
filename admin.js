// The admin panel: every account, with one switch for each paid mock.
// Mock 2 is sold as one bundle (math2 + crit2), so its switch opens or closes every part.
// The database checks that the signed-in account is an admin (the admin SQL, kept outside this public repo),
// so this page is only a view: for anyone else the calls are refused.

const $ = (id) => document.getElementById(id);
let mocks = [];
let bundles = [];
let users = [];
let canManage = false;
let payments = [];
let promos = [];
let receiptUrls = {};
const openAccounts = new Set();
const details = new Map();

setupThemeButton($("theme"));

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const shortDate = (when) => (when ? new Date(when).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "never");

function tiles() {
  const unlocks = users.reduce((all, u) => all + u.unlocked.length, 0);
  const finished = users.reduce((all, u) => all + u.finished, 0);
  const list = [
    ["Accounts", users.length, `${users.filter((u) => u.verified).length} verified`],
    ["Paid mocks", bundles.length, bundles.map((b) => b.title).join(", ") || "none yet"],
    ["Unlocks", unlocks, `${users.filter((u) => u.unlocked.length).length} accounts with a paid mock`],
    ["Mocks finished", finished, "by all accounts"],
  ];
  $("tiles").replaceChildren(...list.map(([label, value, note]) => {
    const tile = element("div", "tile");
    tile.append(element("p", "tile-label", label), element("p", "tile-value", String(value)), element("p", "tile-note", note));
    return tile;
  }));
}

// Paid mocks grouped by number: math2 and crit2 are both Mock 2
function groupBundles() {
  const byNumber = new Map();
  for (const mock of mocks) {
    const n = numberOf(mock.id);
    if (!byNumber.has(n)) byNumber.set(n, { title: `Mock ${n}`, ids: [] });
    byNumber.get(n).ids.push(mock.id);
  }
  return [...byNumber.values()];
}

const hasBundle = (user, bundle) => bundle.ids.every((id) => user.unlocked.includes(id));

async function setAccess(user, bundle, box) {
  const allow = box.checked;
  // Only the parts that need changing, so a half-unlocked mock gets completed
  const change = bundle.ids.filter((id) => user.unlocked.includes(id) !== allow);
  box.disabled = true;
  const results = await Promise.all(change.map((id) => db.rpc("admin_set_access", { target: user.id, mock: id, allow })));
  box.disabled = false;
  const done = change.filter((_, i) => !results[i].error);
  user.unlocked = allow ? [...user.unlocked, ...done] : user.unlocked.filter((id) => !done.includes(id));
  const failed = results.find((r) => r.error);
  if (failed) {
    box.checked = hasBundle(user, bundle);
    $("saved").textContent = `Couldn't save: ${failed.error.message}`;
  } else {
    $("saved").textContent = `${bundle.title} ${allow ? "unlocked for" : "locked for"} ${user.email}.`;
  }
  tiles();
}

// Admins can see every account and unlock anything, so making one is confirmed first
async function setAdmin(user, box) {
  if (box.checked && !confirm(`Make ${user.email} an admin? They will see every account and can unlock mocks.`)) {
    box.checked = false;
    return;
  }
  box.disabled = true;
  const { error } = await db.rpc("admin_set_admin", { target: user.id, make: box.checked });
  box.disabled = false;
  if (error) {
    box.checked = !box.checked;
    $("saved").textContent = `Couldn't save: ${error.message}`;
    return;
  }
  user.admin = box.checked;
  $("saved").textContent = `${user.email} is ${box.checked ? "now an admin" : "no longer an admin"}.`;
}

function toggle(checked, disabled, label, onChange) {
  const cell = element("td", "admin-switch");
  const wrap = element("label", "switch");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = checked;
  box.disabled = disabled;
  box.setAttribute("aria-label", label);
  box.addEventListener("change", () => onChange(box));
  wrap.append(box, element("span", "switch-track"));
  cell.append(wrap);
  return cell;
}

const STATUS = { approved: "Approved", rejected: "Rejected" };
const dateTime = (when) => new Date(when).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Receipts are private, so each one gets a link that works for an hour
async function loadReceiptUrls() {
  const paths = payments.map((p) => p.receipt_path).filter((path) => !path.endsWith("/no-receipt"));
  if (!paths.length) return {};
  const { data } = await db.storage.from("receipts").createSignedUrls(paths, 3600);
  return Object.fromEntries((data || []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
}

function receipt(payment) {
  const url = receiptUrls[payment.receipt_path];
  if (!url) return element("span", "payment-receipt", "No file");
  const link = element("a", "payment-receipt");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  if (/\.(png|jpe?g|webp)$/i.test(payment.receipt_path)) {
    const image = document.createElement("img");
    image.src = url;
    image.alt = `Receipt from ${payment.email}`;
    image.loading = "lazy";
    link.append(image);
  } else {
    link.textContent = /\.pdf$/i.test(payment.receipt_path) ? "PDF" : "File";
    link.setAttribute("aria-label", `Receipt from ${payment.email}`);
  }
  return link;
}

// A real 100% promo code unlocks the mock at once, so a waiting payment that claims one
// did not come through the normal payment form
const suspicious = (payment) => payment.status === "pending" && payment.discount >= 100;

async function review(payment, approve, buttons) {
  if (!approve && !confirm(`Reject the receipt from ${payment.email}? They'll be asked to send a new one.`)) return;
  if (approve) {
    const mock = payment.mock_title || payment.mock_id;
    const question = suspicious(payment)
      ? `Warning: this payment claims a 100% discount, but real 100% codes unlock straight away, so it did not come through the payment form.\n\nUnlock ${mock} for ${payment.email} anyway?`
      : `Unlock ${mock} for ${payment.email}?\n\nCheck that ${amountNote(payment)} arrived in Kaspi from "${payment.sender_name || "?"}".`;
    if (!confirm(question)) return;
  }
  buttons.forEach((button) => { button.disabled = true; });
  const { error } = await db.rpc("admin_review_payment", { payment: payment.id, approve });
  if (error) {
    buttons.forEach((button) => { button.disabled = false; });
    $("payments-note").textContent = `Couldn't save: ${error.message}`;
    return;
  }
  payment.status = approve ? "approved" : "rejected";
  const user = users.find((u) => u.id === payment.user_id);
  if (approve && user) {
    // Approving opens every part of the mock: math2 and crit2 for Mock 2
    const parts = partsOf(payment.mock_id).filter((id) => !user.unlocked.includes(id));
    user.unlocked = [...user.unlocked, ...parts];
    rows();
    tiles();
  }
  $("payments-note").textContent = `${payment.mock_title || payment.mock_id} ${approve ? "unlocked for" : "rejected for"} ${payment.email}.`;
  paymentRows();
}

const tenge = (amount) => `${amount.toLocaleString("ru-RU")} ₸`;
const numberOf = (id) => (id.match(/\d+$/) || [""])[0];
const partsOf = (mockId) => mocks.map((m) => m.id).filter((id) => numberOf(id) === numberOf(mockId));

// What the buyer should have sent, with any promo code
function amountNote(payment) {
  if (!payment.promo_code) return `${tenge(PAYMENT.price)}`;
  if (payment.discount === 100) return `Free with ${payment.promo_code}`;
  return `${tenge(Math.round((PAYMENT.price * (100 - payment.discount)) / 100))} with ${payment.promo_code} (−${payment.discount}%)`;
}

function paymentRows() {
  const waiting = payments.filter((p) => p.status === "pending").length;
  $("payments-count").textContent = waiting ? `${waiting} waiting` : "";
  if (!payments.length) {
    $("payments").replaceChildren(element("p", "panel-empty", "No payments in the last 30 days."));
    return;
  }
  $("payments").replaceChildren(...payments.map((payment) => {
    // Payments sent with just a Kaspi name have no receipt to show
    const hasFile = !payment.receipt_path.endsWith("/no-receipt");
    const item = element("article", `payment ${payment.status}${hasFile ? "" : " no-file"}`);
    const info = element("div", "payment-info");
    info.append(
      element("strong", "", payment.email),
      element("span", "", `${payment.mock_title || payment.mock_id} · ${amountNote(payment)}`),
      suspicious(payment)
        ? element("span", "payment-warning", "⚠ Claims 100% off but is waiting: not sent through the payment form")
        : element("span", "", payment.discount === 100 ? "No transfer needed" : `Kaspi name: ${payment.sender_name}`),
      element("span", "", dateTime(payment.created_at)),
    );
    const actions = element("div", "payment-actions");
    if (payment.status === "pending") {
      const approve = element("button", "payment-approve", "Approve");
      const reject = element("button", "payment-reject", "Reject");
      approve.type = "button";
      reject.type = "button";
      approve.addEventListener("click", () => review(payment, true, [approve, reject]));
      reject.addEventListener("click", () => review(payment, false, [approve, reject]));
      actions.append(approve, reject);
    } else {
      actions.append(element("span", `payment-status ${payment.status}`, STATUS[payment.status]));
    }
    item.append(...(hasFile ? [receipt(payment)] : []), info, actions);
    return item;
  }));
}

async function loadPayments() {
  const { data, error } = await db.rpc("admin_payments");
  if (error) {
    $("payments").replaceChildren(element("p", "panel-empty", `Payments couldn't load: ${error.message}`));
    return;
  }
  payments = data;
  receiptUrls = await loadReceiptUrls();
  paymentRows();
}

function promoRows() {
  if (!promos.length) {
    const row = document.createElement("tr");
    const cell = element("td", "", "No promo codes yet.");
    cell.colSpan = 6;
    row.append(cell);
    $("promo-rows").replaceChildren(row);
    return;
  }
  $("promo-rows").replaceChildren(...promos.map((promo) => {
    const row = document.createElement("tr");
    const remove = element("button", "payment-reject", "Delete");
    remove.type = "button";
    remove.addEventListener("click", () => deletePromo(promo, remove));
    const actions = element("td");
    actions.append(remove);
    row.append(
      element("td", "promo-code-cell", promo.code),
      element("td", "", promo.percent === 100 ? "100% · free" : `${promo.percent}%`),
      element("td", "", promo.max_uses ? `${promo.uses} of ${promo.max_uses}` : `${promo.uses}`),
      element("td", "", promo.for_email || "Anyone"),
      toggle(promo.active, false, `${promo.code} is on`, (box) => setPromoActive(promo, box)),
      actions,
    );
    return row;
  }));
}

async function savePromo(promo) {
  return db.rpc("admin_save_promo", {
    promo: promo.code, pct: promo.percent, use_limit: promo.max_uses, is_active: promo.active, owner_email: promo.for_email || null,
  });
}

// A code nobody can guess, for giveaways: GIFT- and 6 letters or digits (no 0/O or 1/I, so it's easy to read out)
function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `GIFT-${[...bytes].map((b) => chars[b % chars.length]).join("")}`;
}

async function addPromo(e) {
  e.preventDefault();
  const code = $("promo-new-code").value.trim().toUpperCase() || randomCode();
  const email = $("promo-new-email").value.trim().toLowerCase();
  const percent = Number($("promo-new-percent").value);
  // A code for one person is for one mock, unless a limit is typed
  const limit = $("promo-new-limit").value ? Number($("promo-new-limit").value) : $("promo-new-email").value.trim() ? 1 : null;
  const existing = promos.find((p) => p.code === code);
  if (existing && !confirm(`${code} already exists. Replace its discount, limit and email?`)) return;
  const promo = { code, percent, max_uses: limit, active: true, uses: existing ? existing.uses : 0, for_email: email || null };
  const { error } = await savePromo(promo);
  if (error) {
    $("promos-note").textContent = `Couldn't save: ${error.message}`;
    return;
  }
  promos = [promo, ...promos.filter((p) => p.code !== code)];
  $("promos-note").textContent = `${code} saved: ${percent}% off${limit ? `, ${limit} ${limit === 1 ? "use" : "uses"}` : ""}${email ? `, only for ${email}` : ""}.`;
  $("promo-form").reset();
  promoRows();
}

async function setPromoActive(promo, box) {
  box.disabled = true;
  const { error } = await savePromo({ ...promo, active: box.checked });
  box.disabled = false;
  if (error) {
    box.checked = !box.checked;
    $("promos-note").textContent = `Couldn't save: ${error.message}`;
    return;
  }
  promo.active = box.checked;
  $("promos-note").textContent = `${promo.code} is ${box.checked ? "on" : "off"}.`;
}

async function deletePromo(promo, button) {
  if (!confirm(`Delete ${promo.code}? Payments that used it keep their discount.`)) return;
  button.disabled = true;
  const { error } = await db.rpc("admin_delete_promo", { promo: promo.code });
  if (error) {
    button.disabled = false;
    $("promos-note").textContent = `Couldn't delete: ${error.message}`;
    return;
  }
  promos = promos.filter((p) => p !== promo);
  $("promos-note").textContent = `${promo.code} deleted.`;
  promoRows();
}

async function loadPromos() {
  const { data, error } = await db.rpc("admin_promo_codes");
  if (error) {
    const row = document.createElement("tr");
    const cell = element("td", "", `Promo codes couldn't load: ${error.message}`);
    cell.colSpan = 5;
    row.append(cell);
    $("promo-rows").replaceChildren(row);
    return;
  }
  promos = data;
  promoRows();
}

// ── Mock feedback: the survey students fill in under their results ─────────

const BUILT_IN_TITLES = { math: "Mathematics Mock 1", crit: "Critical Thinking & PS Mock 1" };
const DIFFICULTY = { easy: "Too easy", right: "About right", hard: "Too hard", unsure: "Not sure" };
const mockTitle = (id) => mocks.find((m) => m.id === id)?.title || BUILT_IN_TITLES[id] || id;
const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);

function feedbackMessage(id, text, columns) {
  const row = document.createElement("tr");
  const cell = element("td", "", text);
  cell.colSpan = columns;
  row.append(cell);
  $(id).replaceChildren(row);
}

// Per mock: how many answered, the average rating and how hard it felt
function feedbackSummary(list) {
  const byMock = new Map();
  list.forEach((f) => {
    if (!byMock.has(f.mock_id)) byMock.set(f.mock_id, []);
    byMock.get(f.mock_id).push(f);
  });
  $("feedback-summary").replaceChildren(...[...byMock].sort(([a], [b]) => mockTitle(a).localeCompare(mockTitle(b))).map(([id, answers]) => {
    const average = answers.reduce((all, f) => all + f.rating, 0) / answers.length;
    const count = (kind) => `${answers.filter((f) => f.difficulty === kind).length}`;
    const row = document.createElement("tr");
    row.append(
      element("td", "", mockTitle(id)),
      element("td", "", `${answers.length}`),
      element("td", "feedback-stars", `★ ${average.toFixed(1)}`),
      element("td", "", count("easy")),
      element("td", "", count("right")),
      element("td", "", count("hard")),
      element("td", "", count("unsure")),
    );
    return row;
  }));
}

// Question numbers students typed as unclear or wrong, counted per mock, most flagged first
function feedbackFlags(list) {
  const byMock = new Map();
  list.forEach((f) => {
    const numbers = new Set((f.unclear || "").match(/[0-9]{1,3}/g) || []);
    numbers.forEach((n) => {
      if (!byMock.has(f.mock_id)) byMock.set(f.mock_id, new Map());
      const counts = byMock.get(f.mock_id);
      counts.set(Number(n), (counts.get(Number(n)) || 0) + 1);
    });
  });
  if (!byMock.size) {
    $("feedback-flags").replaceChildren(element("p", "panel-empty", "No question flagged yet."));
    return;
  }
  $("feedback-flags").replaceChildren(...[...byMock].map(([id, counts]) => {
    const line = element("p", "feedback-flag-line");
    line.append(element("b", "", `${mockTitle(id)}: `));
    [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).forEach(([n, times]) => {
      line.append(element("span", "feedback-chip", times > 1 ? `Q${n} × ${times}` : `Q${n}`));
    });
    return line;
  }));
}

function feedbackRows(list) {
  $("feedback-rows").replaceChildren(...list.map((f) => {
    const row = document.createElement("tr");
    row.append(
      element("td", "", mockTitle(f.mock_id)),
      element("td", "feedback-stars", stars(f.rating)),
      element("td", "", DIFFICULTY[f.difficulty] || "–"),
      element("td", "", f.unclear || "–"),
      element("td", "feedback-comment", f.comment || "–"),
      element("td", "", f.score ?? "–"),
      element("td", "", shortDate(f.updated_at)),
    );
    return row;
  }));
}

async function loadFeedback() {
  const { data, error } = await db.rpc("admin_mock_feedback");
  if (error) {
    feedbackMessage("feedback-summary", `Feedback couldn't load: ${error.message}`, 7);
    $("feedback-flags").replaceChildren();
    feedbackMessage("feedback-rows", "", 7);
    return;
  }
  $("feedback-count").textContent = data.length ? `${data.length}` : "";
  if (!data.length) {
    feedbackMessage("feedback-summary", "No answers yet. They appear here once students send the survey after a mock.", 7);
    $("feedback-flags").replaceChildren(element("p", "panel-empty", "No question flagged yet."));
    feedbackMessage("feedback-rows", "No answers yet.", 7);
    return;
  }
  feedbackSummary(data);
  feedbackFlags(data);
  feedbackRows(data);
}

// ── One account's details: every finished mock with its time, and its payments ─────────

function duration(ms) {
  if (!ms && ms !== 0) return "–";
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h} h ${String(m).padStart(2, "0")} min`;
  return m ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}

const subjectOf = (mockId) => (/^crit/.test(mockId) ? "Critical Thinking" : /^math/.test(mockId) ? "Math" : mockId);
const mockName = (a) => a.title || `${subjectOf(a.mock_id)} ${numberOf(a.mock_id) || 1}`;

function detailChips(attempts) {
  const timed = attempts.filter((a) => a.used_ms);
  const totalMs = timed.reduce((all, a) => all + a.used_ms, 0);
  const questions = timed.reduce((all, a) => all + (a.answered || 0), 0);
  const best = attempts.reduce((top, a) => Math.max(top, a.score), 0);
  const list = [
    ["Mocks finished", attempts.length],
    ["Total time", timed.length ? duration(totalMs) : "–"],
    ["Average per mock", timed.length ? duration(totalMs / timed.length) : "–"],
    ["Per answered question", questions ? duration(totalMs / questions) : "–"],
    ["Best score", attempts.length ? `${best} / 120` : "–"],
    ["Last mock", attempts.length ? dateTime(attempts[0].finished_at) : "–"],
  ];
  const box = element("div", "detail-chips");
  box.append(...list.map(([label, value]) => {
    const chip = element("div", "detail-chip");
    chip.append(element("span", "", label), element("strong", "", String(value)));
    return chip;
  }));
  return box;
}

function attemptTable(attempts) {
  const wrap = element("div", "table-scroll");
  const table = element("table", "attempts detail-table");
  const head = document.createElement("tr");
  head.append(...["Finished", "Mock", "Score", "Answered", "Correct", "Time used", "Per question"].map((t) => element("th", "", t)));
  const thead = document.createElement("thead");
  thead.append(head);
  const body = document.createElement("tbody");
  body.append(...attempts.map((a) => {
    const row = document.createElement("tr");
    const total = a.total || 30;
    row.append(
      element("td", "", dateTime(a.finished_at)),
      element("td", "", mockName(a)),
      element("td", "", `${a.score} / 120`),
      element("td", "", a.answered == null ? "–" : `${a.answered} of ${total}`),
      element("td", "", a.correct == null ? "–" : `${a.correct} of ${total}`),
      element("td", "", duration(a.used_ms)),
      element("td", "", a.used_ms && a.answered ? duration(a.used_ms / a.answered) : "–"),
    );
    // Finished within 3 minutes: probably opened and closed, not a real try
    if (a.used_ms != null && a.used_ms < 180000) row.className = "detail-quick";
    return row;
  }));
  table.append(thead, body);
  wrap.append(table);
  return wrap;
}

// The weakest topics over all mocks, with at least 2 questions seen
function weakTopics(attempts) {
  const topics = {};
  for (const a of attempts) {
    for (const [name, pair] of Object.entries(a.topics || {})) {
      const [right, count] = pair;
      topics[name] = topics[name] || [0, 0];
      topics[name][0] += right;
      topics[name][1] += count;
    }
  }
  const list = Object.entries(topics).filter(([, [, count]]) => count >= 2)
    .sort((x, y) => x[1][0] / x[1][1] - y[1][0] / y[1][1]).slice(0, 4);
  if (!list.length) return null;
  return element("p", "detail-line", `Weakest topics: ${list.map(([name, [right, count]]) => `${name} ${Math.round((right / count) * 100)}%`).join(" · ")}`);
}

function paymentLines(list) {
  if (!list.length) return element("p", "detail-line", "Payments: none.");
  const box = element("div", "detail-line");
  box.append(element("span", "", "Payments: "));
  box.append(...list.map((p, i) => element("span", `detail-pay ${p.status}`,
    `${i ? " · " : ""}${p.mock_title || p.mock_id} ${STATUS[p.status] ? STATUS[p.status].toLowerCase() : "waiting"} ${shortDate(p.created_at)}${p.promo_code ? ` (${p.promo_code}, −${p.discount}%)` : ""}`)));
  return box;
}

function detailContent(user) {
  const data = details.get(user.id);
  const box = element("div", "detail-box");
  if (!data) {
    box.append(element("p", "detail-line", "Loading…"));
  } else if (data.error) {
    box.append(element("p", "detail-line", `Details couldn't load: ${data.error}`));
  } else {
    box.append(detailChips(data.attempts));
    if (data.attempts.length) {
      box.append(attemptTable(data.attempts));
      if (data.attempts.some((a) => a.used_ms != null && a.used_ms < 180000)) {
        box.append(element("p", "detail-hint", "Faded rows were finished in under 3 minutes, so they were probably opened and closed, not really tried."));
      }
    } else {
      box.append(element("p", "detail-line", "No finished mocks yet."));
    }
    const weak = weakTopics(data.attempts);
    if (weak) box.append(weak);
    box.append(paymentLines(data.payments));
  }
  return box;
}

function detailRow(user) {
  const row = element("tr", "account-details");
  const cell = element("td");
  cell.colSpan = 3 + bundles.length;
  cell.id = `details-${user.id}`;
  cell.append(detailContent(user));
  row.append(cell);
  return row;
}

async function loadDetails(user) {
  const { data, error } = await db.rpc("admin_account_details", { target: user.id });
  details.set(user.id, error ? { error: /function/i.test(error.message) ? "run admin-account-details.sql in Supabase first" : error.message } : data);
  const cell = document.getElementById(`details-${user.id}`);
  if (cell) cell.replaceChildren(detailContent(user));
}

function toggleDetails(user) {
  if (openAccounts.has(user.id)) openAccounts.delete(user.id);
  else {
    openAccounts.add(user.id);
    if (!details.has(user.id) || details.get(user.id).error) {
      details.delete(user.id);
      loadDetails(user);
    }
  }
  rows();
}

function rows() {
  const search = $("search").value.trim().toLowerCase();
  const shown = users.filter((u) => u.email.toLowerCase().includes(search));
  $("admin-rows").replaceChildren(...shown.map((user) => {
    const row = document.createElement("tr");
    const who = element("td", "admin-who");
    const open = element("button", "account-open");
    open.type = "button";
    open.setAttribute("aria-expanded", String(openAccounts.has(user.id)));
    open.setAttribute("aria-controls", `details-${user.id}`);
    open.title = "Show this account's mocks, time and payments";
    open.append(element("strong", "", user.email), element("i", "account-chevron", "›"));
    open.addEventListener("click", () => toggleDetails(user));
    who.append(open);
    who.append(element("span", "", `${user.verified ? "Verified" : "Not verified"} · joined ${shortDate(user.created_at)} · last login ${shortDate(user.last_sign_in_at)}`));
    row.append(who, element("td", "", user.finished ? `${user.finished} · avg ${user.average}` : "–"));
    for (const bundle of bundles) {
      row.append(toggle(hasBundle(user, bundle), !user.verified, `${bundle.title} for ${user.email}`, (box) => setAccess(user, bundle, box)));
    }
    // Only the owner can change admins, and the owner's own switch stays on
    row.append(toggle(user.admin, !canManage || !user.verified || user.owner, `${user.email} is an admin`, (box) => setAdmin(user, box)));
    return openAccounts.has(user.id) ? [row, detailRow(user)] : [row];
  }).flat());
  if (!shown.length) {
    const row = document.createElement("tr");
    const cell = element("td", "", "No accounts match.");
    cell.colSpan = 3 + bundles.length;
    row.append(cell);
    $("admin-rows").replaceChildren(row);
  }
}

(async () => {
  if (!(await setupAccount())) {
    location.replace("login.html");
    return;
  }
  const { data, error } = await db.rpc("admin_overview");
  if (error) {
    $("message").textContent = /admin/i.test(error.message)
      ? "This account isn't an admin."
      : `The panel couldn't load: ${error.message}`;
    return;
  }
  mocks = data.mocks;
  bundles = groupBundles();
  users = data.users;
  canManage = data.can_manage;
  if (!canManage) $("saved").textContent = "Newest accounts first. Only the owner can add or remove admins.";
  $("message").hidden = true;
  $("admin-body").hidden = false;
  const head = document.createElement("tr");
  head.append(element("th", "", "Account"), element("th", "", "Mocks done"), ...bundles.map((b) => element("th", "", b.title)), element("th", "", "Admin"));
  $("admin-head").replaceChildren(head);
  tiles();
  rows();
  $("search").addEventListener("input", rows);
  loadPayments();
  loadPromos();
  loadFeedback();
  $("promo-form").addEventListener("submit", addPromo);
})();
