const $ = (id) => document.getElementById(id);
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

const requested = new URLSearchParams(location.search).get("subject");
const subject = Object.hasOwn(TESTS, requested || "") ? requested : "math";
const test = TESTS[subject];
const total = Math.max(test.total, test.questions.length);
// A test's version is part of the key, so answers saved for an older paper are never scored against a new one
const testKey = `${subject}${test.version ? `@${test.version}` : ""}`;
const storeKey = `pacemock-v8:${testKey}${window.accountId ? `:${window.accountId}` : ""}`;

const question = (i) => test.questions[i] || {
  q: `Question ${i + 1} will appear here.`,
  options: LETTERS.slice(0, 5).map((letter) => `Option ${letter}`),
};

// Writes text into an element, turning ^{...} into superscript
function setText(element, text) {
  element.replaceChildren(...richText(text));
}

function superscripts(text) {
  return text.split(/\^\{([^}]*)\}/).map((part, i) => {
    if (i % 2 === 0) return document.createTextNode(part);
    const sup = document.createElement("sup");
    sup.textContent = part;
    return sup;
  });
}

// In Math tests, fractions such as 3/5, 5x/(27y) or (x + 1)/(x − 2) are drawn stacked.
// Each side is numbers (30 000 counts as one), single letters, π and brackets written together.
// Units like m/s or g/cm^{3}, words like force / area, and fractions inside a power stay as they are.
const stackFractions = /math/i.test(test.title);
const ATOM = String.raw`(?:\((?:[^()]|\([^()]*\))*\)|\[(?:[^\[\]]|\[[^\[\]]*\])*\]|√?\d{1,3}(?: \d{3})+|√?\d+(?:\.\d+)?|√?[a-zA-Zπ])(?:\^\{[^}]*\})?`;
const FRACTION = new RegExp(String.raw`(?<![\w.)\]}{^/√])((?:${ATOM})+)\s*\/\s*((?:${ATOM})+)`, "g");
const isWord = (part) => /^[a-zA-Z]{2,}(\^\{[^}]*\})?$/.test(part);
const isLetter = (part) => /^√?[a-zA-Z](\^\{[^}]*\})?$/.test(part);

function richText(text) {
  const nodes = [];
  let done = 0;
  for (const match of stackFractions ? text.matchAll(FRACTION) : []) {
    const [, top, bottom] = match;
    const inPower = text.lastIndexOf("^{", match.index) > text.lastIndexOf("}", match.index);
    if (inPower || isWord(top) || isWord(bottom) || (isLetter(top) && isLetter(bottom))) continue;
    nodes.push(...superscripts(text.slice(done, match.index)), fraction(top, bottom));
    done = match.index + match[0].length;
  }
  nodes.push(...superscripts(text.slice(done)));
  return nodes;
}

function fraction(top, bottom) {
  // The bar replaces the outer brackets, as in handwriting
  const unwrap = (part) => {
    if (!/^[(\[]/.test(part)) return part;
    let depth = 0;
    for (let i = 0; i < part.length; i++) {
      depth += "([".includes(part[i]) ? 1 : ")]".includes(part[i]) ? -1 : 0;
      if (depth === 0) return i === part.length - 1 ? part.slice(1, -1) : part;
    }
    return part;
  };
  const box = document.createElement("span");
  const parts = [["frac-top", unwrap(top)], ["frac-slash", "/"], ["frac-bottom", unwrap(bottom)]];
  box.className = "frac";
  box.append(...parts.map(([className, part]) => {
    const span = document.createElement("span");
    span.className = className;
    span.append(...superscripts(part));
    return span;
  }));
  return box;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey));
    if (saved) return saved;
  } catch (e) {}
  return { current: 0, answers: {}, marked: {} };
}

// A test finished while signed out waits under the plain key. Signing in claims it for the account.
function claimSignedOutTest() {
  if (!window.accountId) return false;
  const signedOutKey = `pacemock-v8:${testKey}`;
  try {
    const finished = JSON.parse(localStorage.getItem(signedOutKey));
    if (!finished?.finished || localStorage.getItem(storeKey)) return false;
    localStorage.setItem(storeKey, JSON.stringify(finished));
    localStorage.removeItem(signedOutKey);
    return true;
  } catch (e) {
    return false;
  }
}

// The sign-up link carries the finished test as well, because the email often opens in another
// browser (Gmail opens Chrome, while the test was taken inside Telegram or Instagram).
// Written as the paper's version, one letter per question (a = A, - = unanswered) and the seconds used.
function packResult() {
  const picks = Array.from({ length: total }, (_, i) => (i in state.answers ? "abcdefgh"[state.answers[i]] : "-")).join("");
  return `${test.version || 0}_${picks}_${Math.round((state.used || 0) / 1000).toString(36)}`;
}

function claimFromLink() {
  const packed = new URLSearchParams(location.search).get("r");
  if (!packed) return false;
  // Out of the address bar, so a refresh or a copied link doesn't bring it back
  const url = new URL(location.href);
  url.searchParams.delete("r");
  history.replaceState(null, "", url.pathname + url.search + url.hash);
  if (!window.accountId) return false;
  const match = /^(\d+)_([a-h-]+)_([0-9a-z]+)$/.exec(packed);
  if (!match || Number(match[1]) !== (test.version || 0) || match[2].length !== total) return false;
  try {
    if (localStorage.getItem(storeKey)) return false;
    const answers = {};
    [...match[2]].forEach((letter, i) => { if (letter !== "-") answers[i] = "abcdefgh".indexOf(letter); });
    const used = Math.min(test.minutes * 60000, parseInt(match[3], 36) * 1000);
    localStorage.setItem(storeKey, JSON.stringify({ current: 0, answers, marked: {}, finished: true, used }));
    return true;
  } catch (e) {
    return false;
  }
}

const claimed = claimSignedOutTest() || claimFromLink();
let state = loadState(); // saved on every change, so a refresh picks up where it stopped
let timer;
let lastLeft;

function save() {
  try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) {}
}

function clearSaved() {
  try { localStorage.removeItem(storeKey); } catch (e) {}
}

const answeredCount = () => Object.keys(state.answers).length;
const markedCount = () => Object.keys(state.marked).length;

function statusOf(i) {
  if (i === state.current) return "is-current";
  if (state.marked[i]) return "is-marked";
  return i in state.answers ? "is-answered" : "";
}

function renderGrid() {
  const names = { "is-current": "current", "is-marked": "marked", "is-answered": "answered", "": "not answered" };
  $("grid").replaceChildren(...Array.from({ length: total }, (_, i) => {
    const button = document.createElement("button");
    const status = statusOf(i);
    button.type = "button";
    button.className = `number ${status}`;
    button.textContent = i + 1;
    button.setAttribute("aria-label", `Question ${i + 1}, ${names[status]}`);
    button.addEventListener("click", () => goTo(i));
    return button;
  }));
}

function renderOptions(q) {
  // Long option lists go in two columns: A to D, then E to H
  $("options").classList.toggle("two-columns", q.options.length > 5);
  $("options").style.setProperty("--rows", Math.ceil(q.options.length / 2));
  $("options").replaceChildren(...q.options.map((text, i) => {
    const button = document.createElement("button");
    const letter = document.createElement("span");
    const label = document.createElement("span");
    const chosen = state.answers[state.current] === i;
    button.type = "button";
    button.className = chosen ? "option chosen" : "option";
    button.setAttribute("aria-pressed", chosen);
    letter.className = "letter";
    letter.textContent = LETTERS[i];
    setText(label, text);
    button.append(letter, label);
    button.addEventListener("click", () => choose(i));
    return button;
  }));
}

function tableParts(table) {
  const row = (cells, tag) => {
    const tr = document.createElement("tr");
    tr.append(...cells.map((text) => {
      const cell = document.createElement(tag);
      cell.textContent = text;
      return cell;
    }));
    return tr;
  };
  const head = document.createElement("thead");
  const body = document.createElement("tbody");
  head.append(row(table.head, "th"));
  body.append(...table.rows.map((cells) => row(cells, "td")));
  return [head, body];
}

const marksLabel = (marks) => `${marks} ${marks === 1 ? "mark" : "marks"}`;

// Every test is scored out of 120. Marks are only shown per question when they already add up to that
const outOf = test.outOf || 120;
const marksAddUp = test.questions.reduce((all, q) => all + (q.marks || 1), 0) === outOf;
const shownMarks = (q) => (q.marks && marksAddUp ? ` · ${marksLabel(q.marks)}` : "");

function renderTable(table) {
  $("question-table").hidden = !table;
  $("question-table").replaceChildren(...(table ? tableParts(table) : []));
}

function render() {
  const q = question(state.current);
  // Marks stay hidden during the test; the solutions show each question's marks at the end
  $("progress").textContent = `${test.title} · Question ${state.current + 1} of ${total}`;
  $("passage").hidden = !q.passage;
  setText($("passage"), q.passage || "");
  renderTable(q.table);
  $("passage-after").hidden = !q.passageAfter;
  setText($("passage-after"), q.passageAfter || "");
  setText($("question-text"), q.q);
  // A graph belongs to the passage, so it goes above the question
  $("question-text")[q.passage ? "before" : "after"]($("question-image"));
  $("question-image").hidden = !q.image;
  if (q.image) $("question-image").src = q.image;
  $("question-image").alt = q.alt || "";
  $("question-image").classList.toggle("large", Boolean(q.large));
  $("previous").disabled = state.current === 0;
  // On the last question the Next button finishes the test instead
  const last = state.current === total - 1;
  const arrow = element("span", "", " →");
  arrow.setAttribute("aria-hidden", "true");
  $("next").replaceChildren(...(last ? ["Finish"] : ["Next", arrow]));
  const marked = Boolean(state.marked[state.current]);
  $("bookmark").classList.toggle("on", marked);
  $("bookmark").setAttribute("aria-pressed", marked);
  renderOptions(q);
  renderGrid();
}

function renderSide() {
  const closed = Boolean(state.sideClosed);
  $("exam").classList.toggle("side-closed", closed);
  $("toggle-side").setAttribute("aria-expanded", !closed);
  $("toggle-side").setAttribute("aria-label", closed ? "Show question list" : "Hide question list");
}

function update() {
  save();
  render();
}

function goTo(i) {
  state.current = i;
  update();
}

function choose(i) {
  // Tapping the chosen answer again clears it
  if (state.answers[state.current] === i) delete state.answers[state.current];
  else state.answers[state.current] = i;
  update();
}

function toggleMark() {
  if (state.marked[state.current]) delete state.marked[state.current];
  else state.marked[state.current] = true;
  update();
}

function formatTime(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return parts.map((n) => String(n).padStart(2, "0")).join(":");
}

function tick() {
  const left = state.endsAt - Date.now();
  $("time").textContent = formatTime(left);
  $("timer").classList.toggle("low", left <= 5 * 60000);
  const passed = [5, 1].find((minutes) => lastLeft > minutes * 60000 && left <= minutes * 60000);
  if (passed) $("time-alert").textContent = `${passed} minute${passed === 1 ? "" : "s"} left`;
  lastLeft = left;
  if (left <= 0) finish();
}

function runExam() {
  $("intro").hidden = true;
  $("exam").hidden = false;
  timer = setInterval(tick, 1000);
  tick();
  save();
}

// A signed-in student's result goes to their account, for the profile menu
// It carries a summary for the statistics page: time used, how many right, and right per topic.
function saveAttempt(score) {
  if (!db || !window.accountId || !test.questions.length) return;
  const topics = {};
  let correct = 0;
  test.questions.forEach((q, i) => {
    const right = state.answers[i] === q.answer;
    if (right) correct++;
    if (!q.topic) return;
    topics[q.topic] = topics[q.topic] || [0, 0];
    topics[q.topic][0] += right ? 1 : 0;
    topics[q.topic][1]++;
  });
  const answers = {
    picked: state.answers, title: test.title, used: state.used, total: test.questions.length,
    answered: answeredCount(), correct, topics,
  };
  db.from("attempts").insert({ mock_id: subject, score, answers }).then(() => {}, () => {});
}

function finish() {
  clearInterval(timer);
  if ($("confirm").open) $("confirm").close();

  const worth = (q) => q.marks || 1;
  const sum = (list) => list.reduce((all, q) => all + worth(q), 0);
  const raw = sum(test.questions.filter((q, i) => "answer" in q && state.answers[i] === q.answer));
  const scored = Math.round(raw / sum(test.questions) * outOf);

  // Kept in the saved state, so the results are still here after a refresh
  if (!state.finished) {
    state.finished = true;
    state.used = Math.min(test.minutes * 60000, test.minutes * 60000 - (state.endsAt - Date.now()));
    save();
    saveAttempt(scored);
    window.pmTrack?.("mock_finish", {
      subject, score: scored, answered: answeredCount(),
      minutes_used: Math.round(state.used / 60000), signed_in: Boolean(window.accountId),
    });
  } else if (claimed) {
    saveAttempt(scored);
  }

  // Signed out, the results wait behind a free account; after signing in they come back here
  if (!window.accountId && test.questions.length) {
    const back = encodeURIComponent(`mock.html?subject=${subject}&r=${packResult()}`);
    $("gate-register").href = `login.html?mode=register&next=${back}`;
    $("gate-login").href = `login.html?next=${back}`;
    $("results-subject").textContent = test.title;
    $("results-gate").hidden = false;
    window.pmTrack?.("results_gate_shown", { subject });
    $("stats").hidden = true;
    $("results-actions").hidden = true;
    $("intro").hidden = true;
    $("exam").hidden = true;
    $("results").hidden = false;
    return;
  }
  const rows = [
    ["Answered", `${answeredCount()} of ${total}`],
    ["Marked", markedCount()],
    ["Time used", formatTime(state.used)],
  ];
  if (test.questions.length) rows.unshift(["Score", `${scored} of ${outOf}`]);
  $("show-review").hidden = !test.questions.length;
  renderTopics(worth);

  $("results-subject").textContent = test.title;
  $("stats").replaceChildren(...rows.map(([name, value]) => {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = name;
    detail.textContent = value;
    row.append(term, detail);
    return row;
  }));
  $("intro").hidden = true;
  $("exam").hidden = true;
  $("results").hidden = false;
  if (test.questions.length) animateScore(scored, outOf);
  // Students can post their score; the card links back to the free mock
  $("share-score").hidden = !test.questions.length;
  window.pmScoreData = { score: scored, outOf, title: test.title, used: state.used };
  if (test.questions.length) window.pmPrepareScore?.(window.pmScoreData);
  $("share-score").onclick = () => window.pmShareScore?.(window.pmScoreData, $("share-score"));
  showNextMock();
  setupSurvey(scored);
}

// After a mock, point to the next one: start it if this account has it, otherwise its payment on the home page
const NEXT_MOCK = {
  math: { id: "math2", number: 2, text: "30 new Math and 30 new Critical Thinking questions, with worked solutions and your accuracy by topic. One payment opens both." },
  crit: { id: "crit2", number: 2, text: "30 new Critical Thinking and 30 new Math questions, with worked solutions and your accuracy by topic. One payment opens both." },
  math2: { id: "math3", number: 3, text: "30 new Math and 30 new Critical Thinking questions, with worked solutions and your accuracy by topic. One payment opens both." },
  crit2: { id: "crit3", number: 3, text: "30 new Critical Thinking and 30 new Math questions, with worked solutions and your accuracy by topic. One payment opens both." },
};

async function showNextMock() {
  const next = NEXT_MOCK[subject];
  if (!next || !db || !window.accountId) return;
  // The database only returns a paid mock to accounts that have it
  const { data } = await db.from("mocks").select("id").eq("id", next.id).maybeSingle();
  const owned = Boolean(data);
  $("next-mock-title").textContent = `Mock ${next.number}`;
  $("next-mock-text").textContent = owned ? `It's unlocked on your account. ${next.text.replace(/ One payment opens both\.$/, "")}` : next.text;
  $("next-mock-go").textContent = owned ? `Start Mock ${next.number}` : `Get Mock ${next.number} · ${tengeText(PAYMENT.price)}`;
  $("next-mock-go").href = owned ? `mock.html?subject=${next.id}` : `index.html?pay=${next.number}`;
  $("next-mock-go").onclick = () => window.pmTrack?.("next_mock_click", { from: subject, to: next.id, owned });
  $("next-mock").hidden = false;
  window.pmTrack?.("next_mock_shown", { from: subject, to: next.id, owned });
}

// A short survey under the results, once per account and mock; a sent answer can be changed by sending again
const surveyKey = `pacemock-survey:${testKey}:${window.accountId || ""}`;

function setupSurvey(score) {
  const form = $("survey");
  if (!db || !window.accountId || !test.questions.length || form.dataset.ready) return;
  form.dataset.ready = "1";
  if (localStorage.getItem(surveyKey)) {
    $("survey-thanks").hidden = false;
    return;
  }
  form.hidden = false;
  // Stars under the score: a tap picks that rating in the survey and scrolls down to the rest of it
  const peek = $("survey-peek");
  peek.hidden = false;
  peek.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
    form.querySelector(`input[name="rating"][value="${button.dataset.rate}"]`).checked = true;
    peek.hidden = true;
    window.pmTrack?.("survey_peek_click", { subject, rating: Number(button.dataset.rate) });
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const rating = Number(data.get("rating"));
    const error = $("survey-error");
    if (!rating) {
      error.textContent = "Pick a rating from 1 to 5 stars.";
      error.hidden = false;
      return;
    }
    const answer = {
      mock_id: subject,
      rating,
      difficulty: data.get("difficulty") || null,
      unclear: String(data.get("unclear") || "").trim().slice(0, 200) || null,
      comment: String(data.get("comment") || "").trim().slice(0, 1000) || null,
      score,
      updated_at: new Date().toISOString(),
    };
    const send = $("survey-send");
    send.disabled = true;
    send.textContent = "Sending…";
    error.hidden = true;
    const { error: failed } = await db.from("mock_feedback").upsert(answer, { onConflict: "user_id,mock_id" });
    if (failed) {
      send.disabled = false;
      send.textContent = "Send";
      error.textContent = "Couldn't send it. Check your connection and try again.";
      error.hidden = false;
      return;
    }
    localStorage.setItem(surveyKey, "1");
    window.pmTrack?.("survey_submit", {
      subject, rating, difficulty: answer.difficulty || "none",
      flagged: Boolean(answer.unclear), commented: Boolean(answer.comment),
    });
    form.hidden = true;
    $("survey-peek").hidden = true;
    $("survey-thanks").hidden = false;
  });
}

const tengeText = (amount) => `${amount.toLocaleString("ru-RU")} ₸`;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) setText(node, text);
  return node;
}

// The logo's dot climbs the arc as the score counts up. Full marks reaches the end of the arc.
function animateScore(score, max) {
  const fill = $("gauge-fill");
  const length = fill.getTotalLength();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration = calm ? 0 : 1800;
  const start = performance.now();
  $("gauge").hidden = false;

  // A plain timer, because animation frames stop in a background tab and the score must still land
  const draw = () => {
    const t = duration ? Math.min(1, (performance.now() - start) / duration) : 1;
    const share = (score / max) * (1 - (1 - t) ** 3);
    const point = fill.getPointAtLength(share * length);
    fill.setAttribute("stroke-dasharray", `${share * 100} 100`);
    $("gauge-dot").setAttribute("cx", point.x);
    $("gauge-dot").setAttribute("cy", point.y);
    $("gauge-score").textContent = `${Math.round(share * max)}/${max}`;
    if (t < 1) setTimeout(draw, 16);
  };
  draw();
}

// Share of marks earned in each topic, listed on the results
function renderTopics(worth) {
  const topics = {};
  test.questions.forEach((q, i) => {
    if (!q.topic) return;
    topics[q.topic] = topics[q.topic] || { got: 0, max: 0 };
    topics[q.topic].max += worth(q);
    if (state.answers[i] === q.answer) topics[q.topic].got += worth(q);
  });
  const names = Object.keys(topics).sort();
  $("topics").hidden = !names.length;
  $("topic-list").replaceChildren(...names.map((name) => {
    const [code, ...rest] = name.split(" ");
    const percent = Math.round(topics[name].got / topics[name].max * 100);
    const row = element("div", "topic-row");
    const bar = element("span", "topic-bar");
    const fill = element("span", "topic-fill");
    fill.style.width = `${percent}%`;
    bar.append(fill);
    row.append(element("span", "topic-code", code), element("span", "topic-name", rest.join(" ")), bar,
      element("span", "topic-percent", `${percent}%`));
    return row;
  }));
}

function reviewOption(q, chosen, i, text) {
  const mark = i === q.answer ? " right" : i === chosen ? " wrong" : "";
  const option = element("div", `option${mark}`);
  const label = element("span", "", text);
  option.append(element("span", "letter", LETTERS[i]), label);
  return option;
}

function reviewItem(q, index) {
  const chosen = state.answers[index];
  const unanswered = chosen === undefined;
  const right = chosen === q.answer;
  const item = element("article", "review-item");
  item.id = `review-${index + 1}`;
  const title = element("p", "review-title", `Question ${index + 1}${shownMarks(q)}`);
  const status = element("span", `review-status${unanswered ? "" : right ? " right" : " wrong"}`,
    unanswered ? "Not answered" : right ? "Correct" : "Wrong");
  title.append(status);
  item.append(title);

  const text = element("p", "question-text", q.q);
  const image = q.image ? element("img", "question-image") : null;
  if (image) {
    image.src = q.image;
    image.alt = q.alt || "";
    image.classList.toggle("large", Boolean(q.large));
  }
  if (q.passage) item.append(element("p", "passage", q.passage));
  if (q.table) {
    const table = element("table", "question-table");
    table.append(...tableParts(q.table));
    const scroll = element("div", "table-scroll");
    scroll.append(table);
    item.append(scroll);
  }
  if (q.passageAfter) item.append(element("p", "passage", q.passageAfter));
  item.append(...(q.passage ? [image, text] : [text, image]).filter(Boolean));

  const options = element("div", "options");
  options.append(...q.options.map((option, i) => reviewOption(q, chosen, i, option)));
  item.append(options);

  if (q.solutionTyped) {
    const typed = element("img", "solution-sheet solution-typed");
    typed.src = q.solutionTyped;
    typed.alt = `Typed worked solution for question ${index + 1}`;
    typed.loading = "lazy";
    item.append(typed);
  }
  if (q.steps) {
    item.append(solutionCard(q, chosen, index));
  } else if (q.solutionImage) {
    const sheet = element("img", "solution-sheet");
    sheet.src = q.solutionImage;
    sheet.alt = q.solution ? q.solution.replace(/\^\{([^}]*)\}/g, "^$1") : `Worked solution for question ${index + 1}`;
    sheet.loading = "lazy";
    item.append(sheet);
  } else if (q.solution) {
    const solution = element("div", "solution");
    const heading = document.createElement("strong");
    heading.textContent = "Solution";
    const body = document.createElement("span");
    setText(body, q.solution);
    solution.append(heading, body);
    item.append(solution);
  }
  return item;
}

// The worked solution, folded until opened. A wrong pick gets a note about that option first.
function solutionCard(q, chosen, index) {
  const card = element("div", "sol");
  const toggle = element("button", "sol-toggle");
  const label = element("span", "sol-label", "How to solve it");
  const hint = element("span", "sol-hint", "Show");
  const body = element("div", "sol-body");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", `sol-${index + 1}`);
  body.id = `sol-${index + 1}`;
  body.hidden = true;
  toggle.append(label, hint);
  toggle.addEventListener("click", () => {
    const open = body.hidden;
    body.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    hint.textContent = open ? "Hide" : "Show";
  });

  const note = chosen !== undefined && chosen !== q.answer ? q.wrong?.[chosen] : null;
  if (note) {
    const you = element("p", "sol-you");
    const picked = element("strong", "", LETTERS[chosen]);
    you.append("You picked ", picked, ". ", ...richText(note));
    body.append(you);
  }
  const steps = element("ol", "sol-steps");
  steps.append(...q.steps.map((step) => {
    const li = document.createElement("li");
    const text = document.createElement("span");
    // [[...]] marks the answer inside the last step
    step.split(/\[\[(.+?)\]\]/).forEach((part, i) => {
      if (i % 2) text.append(element("span", "sol-answer", part));
      else text.append(...richText(part));
    });
    li.append(text);
    return li;
  }));
  body.append(steps);
  if (q.note) body.append(element("p", "sol-note", q.note));
  card.append(toggle, body);
  return card;
}

// Green for right, red for wrong, gray for skipped. A number jumps to its question.
function reviewNumber(q, index) {
  const chosen = state.answers[index];
  const result = chosen === undefined ? ["is-blank", "not answered"] : chosen === q.answer ? ["is-right", "correct"] : ["is-wrong", "wrong"];
  const button = element("button", `number ${result[0]}`, String(index + 1));
  button.type = "button";
  button.setAttribute("aria-label", `Question ${index + 1}, ${result[1]}`);
  button.addEventListener("click", () => $(`review-${index + 1}`).scrollIntoView({ behavior: "smooth", block: "start" }));
  return button;
}

function showReview(open) {
  if (open && !$("review-list").children.length) {
    $("review-list").append(...test.questions.map(reviewItem));
    $("review-grid").append(...test.questions.map(reviewNumber));
  }
  $("results").hidden = open;
  $("review").hidden = !open;
  scrollTo(0, 0);
}

$("show-review").addEventListener("click", () => showReview(true));
$("retake").addEventListener("click", () => {
  clearSaved();
  location.reload();
});
$("hide-review").addEventListener("click", () => showReview(false));
$("previous").addEventListener("click", () => goTo(state.current - 1));
$("next").addEventListener("click", () => {
  if (state.current === total - 1) $("finish").click();
  else goTo(state.current + 1);
});
$("bookmark").addEventListener("click", toggleMark);
setupThemeButton($("theme"));
$("toggle-side").addEventListener("click", () => {
  state.sideClosed = !state.sideClosed;
  save();
  renderSide();
});
$("finish").addEventListener("click", () => {
  $("confirm-text").textContent = `You've answered ${answeredCount()} of ${total} questions.`;
  $("confirm").showModal();
});
$("keep-going").addEventListener("click", () => $("confirm").close());
$("confirm-finish").addEventListener("click", finish);
$("begin").addEventListener("click", () => {
  state.endsAt = Date.now() + test.minutes * 60000;
  window.pmTrack?.("mock_start", { subject });
  runExam();
});

$("intro-subject").textContent = `${test.title} · ${total} questions · ${test.minutes} minutes`;
render();
renderSide();
if (state.finished) finish();
else if (state.endsAt) runExam();
