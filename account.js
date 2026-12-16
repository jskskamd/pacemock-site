// The statistics page: every mock this account finished, summed up and drawn.
// Each attempt's answers hold a summary (title, time used, right per topic) saved by mock.js.
// Attempts saved before those summaries only have a score, so they count for scores alone.

const $ = (id) => document.getElementById(id);
const OUT_OF = 120;
const PACE = 120; // seconds per question in the real exam: 60 minutes for 30 questions
const TITLES = {
  math: "Mathematics Mock 1",
  math2: "Mathematics Mock 2",
  math3: "Mathematics Mock 3",
  crit: "Critical Thinking & PS Mock 1",
  crit2: "Critical Thinking & PS Mock 2",
  crit3: "Critical Thinking & PS Mock 3",
};
const ORDER = Object.keys(TITLES);

setupThemeButton($("theme"));

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const titleOf = (attempt) => attempt.answers?.title || TITLES[attempt.mock_id] || attempt.mock_id;
const summaryOf = (attempt) => (typeof attempt.answers?.total === "number" ? attempt.answers : null);
const average = (list) => list.reduce((all, n) => all + n, 0) / list.length;
const shortDate = (when) => new Date(when).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function duration(seconds) {
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
  return minutes ? `${minutes} min ${String(whole % 60).padStart(2, "0")} s` : `${whole} s`;
}

// One tooltip for every mark with data-tip, on hover and on keyboard focus
const tip = $("tip");
function showTip(target, x, y) {
  tip.textContent = target.dataset.tip;
  tip.hidden = false;
  const box = tip.getBoundingClientRect();
  const left = Math.min(Math.max(8, x - box.width / 2), innerWidth - box.width - 8);
  tip.style.left = `${left + scrollX}px`;
  tip.style.top = `${y - box.height - 12 + scrollY}px`;
}
document.addEventListener("pointermove", (e) => {
  const target = e.target.closest("[data-tip]");
  if (target) showTip(target, e.clientX, e.clientY);
  else tip.hidden = true;
});
document.addEventListener("focusin", (e) => {
  const target = e.target.closest("[data-tip]");
  if (!target) return;
  const box = target.getBoundingClientRect();
  showTip(target, box.left + box.width / 2, box.top);
});
document.addEventListener("focusout", () => { tip.hidden = true; });

function tiles(attempts) {
  const scores = attempts.map((a) => a.score);
  const best = attempts.reduce((top, a) => (a.score > top.score ? a : top));
  const timed = attempts.map(summaryOf).filter((s) => s && s.used);
  const perQuestion = timed.length ? timed.reduce((all, s) => all + s.used, 0) / 1000 / timed.reduce((all, s) => all + s.total, 0) : null;
  const totalTime = timed.reduce((all, s) => all + s.used, 0) / 1000;
  const list = [
    ["Mocks finished", String(attempts.length), totalTime ? `${duration(totalTime)} of practice` : ""],
    ["Average score", `${Math.round(average(scores))}`, `out of ${OUT_OF}`],
    ["Best score", `${best.score}`, titleOf(best)],
    ["Time per question", perQuestion ? duration(perQuestion) : "–", perQuestion ? (perQuestion <= PACE ? "within the 2-minute pace" : "slower than the 2-minute pace") : "from your next mock"],
  ];
  $("tiles").replaceChildren(...list.map(([label, value, note]) => {
    const tile = element("div", "tile");
    tile.append(element("p", "tile-label", label), element("p", "tile-value", value), element("p", "tile-note", note));
    return tile;
  }));
}

// Columns for each attempt, on a fixed 0–120 scale with light guide lines
function timeline(attempts) {
  const shown = attempts.slice(-24);
  const plot = element("div", "columns-plot");
  for (const mark of [0, 30, 60, 90, 120]) {
    const line = element("div", "guide");
    line.style.bottom = `${(mark / OUT_OF) * 100}%`;
    line.append(element("span", "guide-label", String(mark)));
    plot.append(line);
  }
  const bars = element("div", "columns-bars");
  shown.forEach((attempt) => {
    const slot = element("div", "column-slot");
    const bar = element("div", "column");
    bar.style.height = `${Math.max(1.5, (attempt.score / OUT_OF) * 100)}%`;
    bar.classList.add(`column-${subjectOf(attempt.mock_id)}`);
    bar.tabIndex = 0;
    bar.dataset.tip = `${titleOf(attempt)} · ${attempt.score}/${OUT_OF} · ${shortDate(attempt.finished_at)}`;
    bar.setAttribute("aria-label", bar.dataset.tip);
    slot.append(bar);
    bars.append(slot);
  });
  plot.append(bars);
  // Dates only under the first and last column, so they never collide
  const axis = element("div", "columns-axis");
  axis.append(element("span", "", shortDate(shown[0].finished_at)));
  if (shown.length > 1) axis.append(element("span", "", shortDate(shown.at(-1).finished_at)));
  $("timeline").replaceChildren(plot, axis);
}

function hbar(label, value, max, valueText, tipText, marker) {
  const row = element("div", "hbar");
  const track = element("div", "hbar-track");
  const fill = element("div", "hbar-fill");
  fill.style.width = `${Math.max(1, Math.min(100, (value / max) * 100))}%`;
  fill.tabIndex = 0;
  fill.dataset.tip = tipText;
  fill.setAttribute("aria-label", tipText);
  track.append(fill);
  if (marker !== undefined) {
    const line = element("div", "hbar-marker");
    line.style.left = `${(marker / max) * 100}%`;
    track.append(line);
  }
  row.append(element("span", "hbar-label", label), track, element("span", "hbar-value", valueText));
  return row;
}

function groupByMock(attempts) {
  const groups = new Map();
  for (const attempt of attempts) {
    if (!groups.has(attempt.mock_id)) groups.set(attempt.mock_id, []);
    groups.get(attempt.mock_id).push(attempt);
  }
  const rank = (id) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
}

function byMock(groups) {
  $("by-mock").replaceChildren(...groups.map(([, list]) => {
    const scores = list.map((a) => a.score);
    const mean = Math.round(average(scores));
    const best = Math.max(...scores);
    const tries = `${list.length} ${list.length === 1 ? "try" : "tries"}`;
    return hbar(titleOf(list[0]), mean, OUT_OF, String(mean), `${titleOf(list[0])} · average ${mean}/${OUT_OF} · best ${best} · ${tries}`);
  }));
}

function byTime(groups) {
  const rows = groups.map(([, list]) => {
    const timed = list.map(summaryOf).filter((s) => s && s.used);
    if (!timed.length) return null;
    const seconds = timed.reduce((all, s) => all + s.used, 0) / 1000 / timed.reduce((all, s) => all + s.total, 0);
    return [titleOf(list[0]), seconds];
  }).filter(Boolean);
  if (!rows.length) {
    $("by-time").replaceChildren(element("p", "panel-empty", "Your next finished mock will show here."));
    return;
  }
  const max = Math.max(PACE * 1.5, ...rows.map(([, s]) => s));
  $("by-time").replaceChildren(...rows.map(([title, seconds]) =>
    hbar(title, seconds, max, duration(seconds), `${title} · ${duration(seconds)} per question`, PACE)));
}

// Topics are named like "M4 Algebra" or "CT Identifying an Assumption"
const AREAS = { M: "Math", CT: "Critical Thinking", PS: "Problem Solving" };

function byTopic(attempts) {
  const topics = {};
  for (const summary of attempts.map(summaryOf).filter(Boolean)) {
    for (const [name, [right, count]] of Object.entries(summary.topics || {})) {
      topics[name] = topics[name] || [0, 0];
      topics[name][0] += right;
      topics[name][1] += count;
    }
  }
  const names = Object.keys(topics);
  if (!names.length) {
    $("by-topic").replaceChildren(element("p", "panel-empty", "Your next finished mock will show here."));
    return;
  }
  const groups = {};
  for (const name of names) {
    const code = name.split(" ")[0];
    const area = AREAS[code] || AREAS[code.replace(/\d+$/, "")] || "Other";
    (groups[area] = groups[area] || []).push(name);
  }
  const blocks = Object.entries(groups).map(([area, list]) => {
    const block = element("div", "topic-group");
    block.append(element("h3", "", area));
    list.sort((a, b) => topics[a][0] / topics[a][1] - topics[b][0] / topics[b][1]);
    const bars = element("div", "hbars");
    bars.append(...list.map((name) => {
      const [right, count] = topics[name];
      const percent = Math.round((right / count) * 100);
      const label = name.split(" ").slice(1).join(" ");
      return hbar(label, percent, 100, `${percent}%`, `${label} · ${right} of ${count} right`);
    }));
    block.append(bars);
    return block;
  });
  $("by-topic").replaceChildren(...blocks);
}

// ── Next step, sections and percentiles ─────────────────────────────────────

const SUBJECT_MOCKS = { math: ["math", "math2", "math3"], crit: ["crit", "crit2", "crit3"] };
const SUBJECT_NAMES = { math: "Math", crit: "Critical Thinking" };
const FREE = new Set(["math", "crit"]);
const subjectOf = (id) => (String(id).startsWith("crit") ? "crit" : "math");
const mockLabel = (id) => `${SUBJECT_NAMES[subjectOf(id)]} Mock ${(String(id).match(/\d+$/) || ["1"])[0]}`;
const store = {
  get: (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, value); } catch (e) {} },
};

// NUET 2027, the same schedule as the homepage countdown
const SESSIONS = [
  { date: "2027-02-07", cities: ["Astana", "Kostanay", "Aktau", "Kokshetau", "Ust-Kamenogorsk"] },
  { date: "2027-02-14", cities: ["Almaty", "Shymkent", "Kyzylorda", "Taraz", "Turkistan"] },
  { date: "2027-02-21", cities: ["Almaty", "Atyrau", "Karaganda", "Uralsk"] },
  { date: "2027-02-28", cities: ["Astana", "Pavlodar", "Semey", "Aktobe"] },
];
const CITIES = [...new Set(SESSIONS.flatMap((s) => s.cities))].sort();
const examStart = (s) => new Date(`${s.date}T00:00:00+05:00`);

function countdown() {
  const box = element("div", "next-count");
  const label = element("label", "next-city");
  label.append(element("span", "", "My NUET city"));
  const select = document.createElement("select");
  select.append(new Option("Choose…", ""), ...CITIES.map((c) => new Option(c, c)));
  select.value = CITIES.includes(store.get("pm-nuet-city")) ? store.get("pm-nuet-city") : "";
  label.append(select);
  const when = element("p", "next-when");
  const days = element("p", "next-days");
  const render = () => {
    const city = select.value;
    if (!city) {
      when.textContent = "7–28 February 2027";
      days.textContent = "Pick your city to see your date";
      return;
    }
    const list = SESSIONS.filter((s) => s.cities.includes(city));
    const next = list.find((s) => examStart(s).getTime() + 86400000 > Date.now()) || list.at(-1);
    const left = Math.floor((examStart(next) - Date.now()) / 86400000);
    when.textContent = examStart(next).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "Asia/Almaty" });
    days.textContent = left > 1 ? `${left} days left` : left === 1 ? "1 day left" : left === 0 ? "Tomorrow!" : "Exam day has passed";
  };
  select.addEventListener("change", () => { store.set("pm-nuet-city", select.value); render(); });
  render();
  const all = element("a", "next-all", "All dates and cities →");
  all.href = "nuet-2027";
  box.append(label, when, days, all);
  return box;
}

function topicTotals(attempts) {
  const topics = {};
  for (const summary of attempts.map(summaryOf).filter(Boolean)) {
    for (const [name, [right, count]] of Object.entries(summary.topics || {})) {
      topics[name] = topics[name] || [0, 0];
      topics[name][0] += right;
      topics[name][1] += count;
    }
  }
  return topics;
}
const topicSubject = (name) => (/^(CT|PS)\b/.test(name) ? "crit" : "math");
const topicLabel = (name) => name.split(" ").slice(1).join(" ") || name;

// One clear suggestion: what to do next, and a button that does it
function recommendation(attempts, accessible) {
  const canOpen = (id) => FREE.has(id) || accessible.has(id);
  // A mock this account doesn't have opens its payment on the home page
  const link = (id) => (canOpen(id) ? `mock.html?subject=${id}` : `index.html?pay=${(String(id).match(/\d+$/) || ["1"])[0]}`);
  if (!attempts.length) {
    return {
      title: "Start with the free Math Mock 1",
      text: "30 questions, 60 minutes, like the real exam. Your score, the worked solutions and your accuracy by topic will appear on this page.",
      href: "mock.html?subject=math",
      action: "Start free Math Mock 1",
    };
  }
  const taken = new Set(attempts.map((a) => a.mock_id));
  for (const subject of ["math", "crit"]) {
    if (![...taken].some((id) => subjectOf(id) === subject)) {
      return {
        title: `Try ${SUBJECT_NAMES[subject]} too`,
        text: `NUET has two sections, and you haven't tried ${SUBJECT_NAMES[subject]} yet. Mock 1 is free and shows where you stand.`,
        href: `mock.html?subject=${subject}`,
        action: `Start free ${SUBJECT_NAMES[subject]} Mock 1`,
      };
    }
  }
  const best = (subject) => Math.max(...attempts.filter((a) => subjectOf(a.mock_id) === subject).map((a) => a.score));
  const weak = best("math") <= best("crit") ? "math" : "crit";
  const topics = topicTotals(attempts);
  const weakest = Object.keys(topics)
    .filter((name) => topicSubject(name) === weak && topics[name][1] >= 3)
    .sort((a, b) => topics[a][0] / topics[a][1] - topics[b][0] / topics[b][1])[0];
  const topicText = weakest
    ? `Your weakest topic is ${topicLabel(weakest)} (${Math.round((topics[weakest][0] / topics[weakest][1]) * 100)}% right). Go through those solutions first. `
    : "";
  const untaken = SUBJECT_MOCKS[weak].find((id) => !taken.has(id));
  if (untaken) {
    return {
      title: `Next: ${mockLabel(untaken)}`,
      text: `${SUBJECT_NAMES[weak]} is your lower section (best ${best(weak)}/120). ${topicText}Then take ${mockLabel(untaken)} to practise on new questions.`,
      href: link(untaken),
      action: canOpen(untaken) ? `Start ${mockLabel(untaken)}` : `Unlock ${mockLabel(untaken)}`,
    };
  }
  // Every mock in that section done: retake the lowest one
  const scores = SUBJECT_MOCKS[weak].map((id) => [id, Math.max(...attempts.filter((a) => a.mock_id === id).map((a) => a.score))]);
  const [lowId, lowScore] = scores.sort((a, b) => a[1] - b[1])[0];
  return {
    title: `Beat your ${lowScore} on ${mockLabel(lowId)}`,
    text: `You've done every ${SUBJECT_NAMES[weak]} mock. ${topicText}Then retake your lowest one under the timer.`,
    href: link(lowId),
    action: `Retake ${mockLabel(lowId)}`,
  };
}

function nextStep(attempts, accessible) {
  const tip = recommendation(attempts, accessible);
  const advice = element("div", "next-advice");
  advice.append(element("p", "next-kicker", "Your next step"), element("h2", "", tip.title), element("p", "next-text", tip.text));
  const last = attempts.at(-1);
  if (last) {
    const daysAgo = Math.floor((Date.now() - new Date(last.finished_at)) / 86400000);
    if (daysAgo >= 7) advice.append(element("p", "next-nudge", `Your last mock was ${daysAgo} days ago. One full mock a week keeps you exam-ready.`));
  }
  const go = element("a", "next-go", `${tip.action} →`);
  go.href = tip.href;
  go.addEventListener("click", () => window.pmTrack?.("stats_next_step", { action: tip.action }));
  advice.append(go);
  $("next-step").replaceChildren(advice, countdown());
  $("next-step").hidden = false;
}

function sections(attempts) {
  const cards = ["math", "crit"].map((subject) => {
    const list = attempts.filter((a) => subjectOf(a.mock_id) === subject);
    const card = element("div", `section-card section-${subject}`);
    card.append(element("h3", "", SUBJECT_NAMES[subject]));
    if (!list.length) {
      card.append(element("p", "section-empty", "Not tried yet."));
      const go = element("a", "section-link", `Start free ${SUBJECT_NAMES[subject]} Mock 1 →`);
      go.href = `mock.html?subject=${subject}`;
      card.append(go);
      return card;
    }
    const best = Math.max(...list.map((a) => a.score));
    const latest = list.at(-1).score;
    const change = list.length > 1 ? latest - list[0].score : null;
    const numbers = element("div", "section-numbers");
    const stat = (label, value, note) => {
      const box = element("div", "section-stat");
      box.append(element("span", "", label), element("strong", "", value));
      if (note) box.append(element("em", note.startsWith("+") ? "up" : note.startsWith("−") ? "down" : "", note));
      return box;
    };
    numbers.append(
      stat("Best", `${best}`),
      stat("Latest", `${latest}`, change === null ? "" : change > 0 ? `+${change} since first` : change < 0 ? `−${-change} since first` : "same as first"),
    );
    card.append(numbers);

    // Target: kept on this device, checked against the best score
    const saved = Number(store.get(`pm-target-${subject}`)) || "";
    const targetRow = element("label", "section-target");
    targetRow.append(element("span", "", "My target"));
    const input = document.createElement("input");
    input.type = "number";
    input.min = "1";
    input.max = String(OUT_OF);
    input.inputMode = "numeric";
    input.placeholder = "e.g. 80";
    input.value = saved;
    input.setAttribute("aria-label", `Target score for ${SUBJECT_NAMES[subject]}, out of 120`);
    targetRow.append(input, element("span", "", "/ 120"));
    const track = element("div", "section-track");
    const fill = element("div", "section-fill");
    fill.style.width = `${(best / OUT_OF) * 100}%`;
    const marker = element("div", "section-marker");
    track.append(fill, marker);
    const gap = element("p", "section-gap");
    const render = () => {
      const target = Math.min(OUT_OF, Math.max(0, Math.round(Number(input.value) || 0)));
      marker.hidden = !target;
      marker.style.left = `${(target / OUT_OF) * 100}%`;
      gap.textContent = !target ? "Set a target to track it." : best >= target ? `Target reached with ${best}. Time to aim higher?` : `${target - best} points to your target.`;
    };
    input.addEventListener("input", () => { store.set(`pm-target-${subject}`, input.value); render(); renderTotal(); });
    render();
    card.append(targetRow, track, gap, element("div", "section-rank"));
    card.dataset.best = String(best);
    return card;
  });

  const total = element("p", "sections-total");
  const renderTotal = () => {
    const [m, c] = cards.map((card) => Number(card.dataset.best || 0));
    if (!m || !c) {
      total.textContent = "Try both sections to see your best total out of 240.";
      return;
    }
    const tm = Number(store.get("pm-target-math")) || 0;
    const tc = Number(store.get("pm-target-crit")) || 0;
    total.textContent = `Best total: ${m + c} / 240 (Math ${m} + Critical Thinking ${c})${tm && tc ? ` · your target ${tm + tc}` : ""}`;
  };
  renderTotal();
  $("sections").replaceChildren(...cards, total);
}

// "Better than X% of students": counts only, from a database function. Hidden if it isn't set up yet.
async function percentiles() {
  const { data, error } = await db.rpc("my_percentiles");
  if (error || !Array.isArray(data)) return;
  for (const subject of ["math", "crit"]) {
    const box = document.querySelector(`.section-${subject} .section-rank`);
    if (!box) continue;
    const rows = data.filter((r) => subjectOf(r.mock_id) === subject)
      .sort((a, b) => SUBJECT_MOCKS[subject].indexOf(a.mock_id) - SUBJECT_MOCKS[subject].indexOf(b.mock_id));
    box.replaceChildren(...rows.map((r) => {
      const others = r.students - 1;
      const line = element("p", "rank-line");
      if (others < 5) {
        line.textContent = `${mockLabel(r.mock_id)}: not enough students yet to compare`;
        return line;
      }
      const percent = Math.round((r.below / others) * 100);
      line.append(`${mockLabel(r.mock_id)}: your ${r.best} is better than `, element("strong", "", `${percent}%`), ` of ${others} students`);
      return line;
    }));
  }
}

function table(attempts) {
  $("attempt-rows").replaceChildren(...attempts.slice(-15).reverse().map((attempt) => {
    const summary = summaryOf(attempt);
    const row = document.createElement("tr");
    const cells = [
      titleOf(attempt),
      `${attempt.score}/${OUT_OF}`,
      summary ? `${summary.correct} of ${summary.total}` : "–",
      summary?.used ? duration(summary.used / 1000) : "–",
      shortDate(attempt.finished_at),
    ];
    row.append(...cells.map((text) => element("td", "", text)));
    return row;
  }));
}

(async () => {
  const user = await setupAccount();
  if (!user) {
    location.replace("login.html");
    return;
  }
  $("me-email").textContent = user.email;
  $("me-avatar").textContent = user.email[0].toUpperCase();
  // Only admins get an answer of true; for everyone else the button stays hidden
  db.rpc("is_admin").then(({ data }) => { $("admin-link").hidden = data !== true; });
  $("me-joined").textContent = `Member since ${new Date(user.created_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`;

  const [{ data, error }, { data: open }] = await Promise.all([
    db.from("attempts").select("mock_id, score, answers, finished_at").order("finished_at", { ascending: true }).limit(1000),
    // Only the paid mocks this account may open come back
    db.from("mocks").select("id"),
  ]);
  if (error) {
    $("message").textContent = "Your results couldn't be loaded. Refresh the page to try again.";
    return;
  }
  nextStep(data, new Set((open || []).map((m) => m.id)));
  if (!data.length) {
    $("message").textContent = "Your statistics will appear here after your first finished mock.";
    return;
  }
  $("message").hidden = true;
  $("stats-body").hidden = false;
  const groups = groupByMock(data);
  tiles(data);
  timeline(data);
  byMock(groups);
  byTime(groups);
  byTopic(data);
  table(data);
  sections(data);
  percentiles();
})();
