/* Pacemock · New Year Edition 2027 · homepage seasonal layer
   Loads after the page's own scripts (auth.js, pay.js and the inline homepage script),
   which keep all of the site's behaviour. This file only adds the winter details:
   snow, the garland, fireworks and easter eggs, the countdowns and the NUET city picker.
   Everything is kept inside one function, so no name here can clash with the site's code. */

(() => {
"use strict";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};
const hero = $("hero");
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}


const NEW_YEAR = new Date("2027-01-01T00:00:00+05:00"); // midnight in Astana

// ---- Gentle chime for bulbs and the ornament (only ever after a click) ----
let audio;
function chime(freq = 880, length = 0.9) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime;
    [1, 2.76, 5.4].forEach((ratio, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = freq * ratio;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.05 / (i + 1), t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length / (i + 1));
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + length);
    });
  } catch (e) {}
}

// ---- Snow ----
const Snow = (() => {
  const canvas = $("snow");
  const ctx = canvas.getContext("2d");
  let flakes = [], w = 0, h = 0, dpr = 1, frame = 0, running = false;
  let wind = 0, windTarget = 0, lastX = null;
  let color = "255,255,255";
  let enabled = store.get("pm-snow") !== "off";

  function recolor() {
    color = document.documentElement.dataset.theme === "light" ? "120,150,205" : "255,255,255";
    if (!running) drawFrame();
  }

  function makeFlake(anyY) {
    const z = Math.random(); // depth: 0 far, 1 near
    return {
      x: Math.random() * w,
      y: anyY ? Math.random() * h : -10,
      r: 0.6 + z * 2.2,
      vy: 0.25 + z * 0.9,
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.004 + Math.random() * 0.01,
      a: 0.35 + z * 0.55,
      crystal: z > 0.86, // the nearest few are drawn as six-armed crystals
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.01,
    };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(150, (w * h) / 10000));
    flakes = Array.from({ length: count }, () => makeFlake(true));
    if (!running) drawFrame();
  }

  function crystal(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot);
    ctx.strokeStyle = `rgba(${color},${f.a})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    const s = f.r * 2.4;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const cx = Math.cos(a), sy = Math.sin(a);
      ctx.moveTo(0, 0); ctx.lineTo(cx * s, sy * s);
      // little branches
      const bx = cx * s * 0.6, by = sy * s * 0.6;
      ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + 0.6) * s * 0.3, by + Math.sin(a + 0.6) * s * 0.3);
      ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a - 0.6) * s * 0.3, by + Math.sin(a - 0.6) * s * 0.3);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawFrame() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      if (f.crystal) { crystal(f); continue; }
      ctx.beginPath();
      ctx.fillStyle = `rgba(${color},${f.a})`;
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function step() {
    wind += (windTarget - wind) * 0.02;
    windTarget *= 0.985;
    for (const f of flakes) {
      f.sway += f.swaySpeed;
      f.y += f.vy;
      f.x += Math.sin(f.sway) * 0.35 + wind * (0.4 + f.r * 0.3);
      f.rot += f.spin;
      if (f.y > h + 10) Object.assign(f, makeFlake(false));
      if (f.x > w + 10) f.x = -10;
      if (f.x < -10) f.x = w + 10;
    }
    drawFrame();
    frame = requestAnimationFrame(step);
  }

  function start() {
    if (running || !enabled || reduceMotion.matches || document.hidden) return;
    running = true;
    frame = requestAnimationFrame(step);
  }
  function stop() { running = false; cancelAnimationFrame(frame); }

  // Moving the pointer stirs a light breeze
  window.addEventListener("pointermove", (e) => {
    if (lastX != null) windTarget = Math.max(-2, Math.min(2, windTarget + (e.clientX - lastX) * 0.004));
    lastX = e.clientX;
  }, { passive: true });

  let resizeTimer;
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 150); });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  reduceMotion.addEventListener?.("change", () => (reduceMotion.matches ? (stop(), drawFrame()) : start()));

  function setEnabled(on) {
    enabled = on;
    store.set("pm-snow", on ? "on" : "off");
    canvas.classList.toggle("off", !on);
    on ? start() : setTimeout(() => { if (!enabled) stop(); }, 800);
  }

  recolor();
  resize();
  canvas.classList.toggle("off", !enabled);
  start();
  return { recolor, setEnabled, get enabled() { return enabled; } };
})();

const snowToggle = $("snow-toggle");
const syncSnowButton = () => {
  snowToggle.setAttribute("aria-pressed", String(Snow.enabled));
  snowToggle.setAttribute("aria-label", Snow.enabled ? "Turn snowfall off" : "Turn snowfall on");
};
syncSnowButton();
snowToggle.addEventListener("click", () => { Snow.setEnabled(!Snow.enabled); syncSnowButton(); });

// ---- Fireworks ----
const Fireworks = (() => {
  const canvas = $("fireworks");
  const ctx = canvas.getContext("2d");
  const COLORS = ["#f2b544", "#ffe7a8", "#9fd0ff", "#ffffff", "#e0565b", "#5ee6c9", "#8b7bff"];
  let parts = [], frame = 0, dpr = 1;

  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function burst(x, y, n = 70) {
    if (reduceMotion.matches) return;
    if (!frame) size();
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const second = COLORS[Math.floor(Math.random() * COLORS.length)];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      const speed = 2 + Math.random() * 3.5;
      parts.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 1, decay: 0.012 + Math.random() * 0.012, c: Math.random() < 0.7 ? color : second, r: 1.2 + Math.random() * 1.6 });
    }
    if (!frame) frame = requestAnimationFrame(loop);
  }

  function loop() {
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    ctx.globalCompositeOperation = "lighter";
    parts = parts.filter((p) => p.life > 0);
    for (const p of parts) {
      p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.045;
      p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      ctx.globalAlpha = Math.max(p.life, 0);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (parts.length) frame = requestAnimationFrame(loop);
    else { ctx.clearRect(0, 0, innerWidth, innerHeight); frame = 0; }
  }

  return { burst };
})();

// ---- Greeting toast, in the three languages Pacemock students speak ----
const GREETINGS = ["Happy New Year 2027! ✦", "Жаңа жылыңызбен! ✦", "С Новым годом! ✦"];
let greetIndex = 0, greetTimer;
function greet(text) {
  const g = $("greeting");
  g.textContent = text || GREETINGS[greetIndex++ % GREETINGS.length];
  g.classList.add("show");
  clearTimeout(greetTimer);
  greetTimer = setTimeout(() => g.classList.remove("show"), 3200);
}

function celebrate(x, y) {
  greet();
  if (reduceMotion.matches) return;
  const cx = x ?? innerWidth / 2, cy = y ?? innerHeight / 3;
  Fireworks.burst(cx, cy, 90);
  [[-0.28, -0.05], [0.26, 0.02], [-0.12, 0.12], [0.14, -0.12], [0, 0.05]].forEach(([dx, dy], i) => {
    setTimeout(() => Fireworks.burst(innerWidth * (0.5 + dx), innerHeight * (0.32 + dy), 60), 260 * (i + 1));
  });
}

// ---- Garland ----
const Garland = (() => {
  const wire = document.querySelector(".garland-wire path");
  const bulbsBox = $("bulbs");
  const COLORS = ["#f2b544", "#9fd0ff", "#e0565b", "#5ee6c9", "#ffffff", "#8b7bff"];
  let bulbs = [];

  function build() {
    const width = hero.clientWidth;
    const loops = width < 520 ? 3 : width < 900 ? 5 : 7;
    const span = 1200 / loops;
    let d = "M-6 6";
    for (let i = 0; i < loops; i++) {
      const x0 = i * span, x1 = (i + 1) * span;
      d += ` Q ${x0 + span / 2} ${i % 2 ? 66 : 58} ${x1 + (i === loops - 1 ? 6 : 0)} 6`;
    }
    wire.setAttribute("d", d);
    const total = wire.getTotalLength();
    const perLoop = width < 520 ? 3 : 4;
    const n = loops * perLoop;
    const svgH = wire.ownerSVGElement.clientHeight || 70;
    const offState = bulbs.map((b) => b.classList.contains("off"));
    bulbsBox.replaceChildren();
    bulbs = [];
    for (let i = 0; i < n; i++) {
      const p = wire.getPointAtLength(((i + 0.5) / n) * total);
      const b = document.createElement("span");
      b.className = "bulb";
      if (offState[i]) b.classList.add("off");
      b.style.left = `${(p.x / 1200) * 100}%`;
      b.style.top = `${(p.y / 70) * svgH - 2}px`;
      b.style.setProperty("--c", COLORS[i % COLORS.length]);
      b.style.setProperty("--gd", `${-(Math.random() * 3).toFixed(2)}s`);
      b.style.setProperty("--sd", `${-(Math.random() * 5).toFixed(2)}s`);
      b.dataset.i = i;
      bulbsBox.append(b);
      bulbs.push(b);
    }
  }

  bulbsBox.addEventListener("click", (e) => {
    const b = e.target.closest(".bulb");
    if (!b) return;
    b.classList.toggle("off");
    b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
    chime(b.classList.contains("off") ? 523 : 784 + (b.dataset.i % 6) * 60, 0.7);
    // Switch every light off and the night shows its stars
    if (bulbs.every((x) => x.classList.contains("off"))) {
      hero.classList.add("lights-out");
      greet("Shh… make a wish ✨");
      setTimeout(() => {
        bulbs.forEach((x, i) => setTimeout(() => x.classList.remove("off"), i * 70));
        setTimeout(() => hero.classList.remove("lights-out"), bulbs.length * 70);
      }, 2600);
    }
  });
  bulbsBox.addEventListener("animationend", (e) => e.target.classList.remove("pop"));

  let t;
  new ResizeObserver(() => { clearTimeout(t); t = setTimeout(build, 120); }).observe(hero);
  build();
})();

// ---- Ornament: three quick taps set off fireworks ----
(() => {
  const ornament = $("ornament");
  let taps = 0, tapTimer;
  ornament.addEventListener("click", () => {
    ornament.classList.remove("ring"); void ornament.offsetWidth; ornament.classList.add("ring");
    chime(660 + taps * 220, 1.1);
    taps++;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => { taps = 0; }, 1400);
    if (taps >= 3) {
      taps = 0;
      const r = ornament.getBoundingClientRect();
      celebrate(r.left + r.width / 2, r.top - 60);
    }
  });
})();

// ---- The sample question can actually be answered ----
(() => {
  const options = $("preview-options");
  const toast = $("preview-toast");
  options.addEventListener("click", (e) => {
    const opt = e.target.closest("span");
    if (!opt || !options.contains(opt)) return;
    options.querySelectorAll("span").forEach((s) => s.classList.remove("picked", "wrong", "right"));
    if (opt.hasAttribute("data-correct")) {
      opt.classList.add("right");
      toast.textContent = "Correct! 3ˣ = 3 or 9, so x = 1 or 2 ✦ +4 marks";
      const r = opt.getBoundingClientRect();
      Fireworks.burst(r.left + r.width / 2, r.top, 50);
      chime(988, 1.2);
    } else {
      opt.classList.add("wrong");
      toast.textContent = "Not quite. Try letting y = 3ˣ";
    }
    toast.classList.add("show");
  });
})();

// ---- Countdown to 2027 ----
(() => {
  const band = $("countdown");
  const d = $("cd-d"), h = $("cd-h"), m = $("cd-m"), s = $("cd-s");
  const pad = (n) => String(n).padStart(2, "0");
  let celebrated = false, timer;
  function tick() {
    const left = NEW_YEAR - Date.now();
    if (left <= 0) {
      band.classList.add("done");
      $("countdown-title").textContent = "Happy New Year 2027! Your first mock of the year is waiting.";
      band.querySelector(".countdown-kicker").innerHTML = "It's <em>2027</em> in Astana";
      if (!celebrated) { celebrated = true; setTimeout(() => celebrate(), 600); }
      clearInterval(timer);
      return;
    }
    const sec = Math.floor(left / 1000);
    const days = Math.floor(sec / 86400), hours = Math.floor(sec / 3600) % 24, mins = Math.floor(sec / 60) % 60, secs = sec % 60;
    d.textContent = pad(days); h.textContent = pad(hours); m.textContent = pad(mins); s.textContent = pad(secs);
  }
  tick();
  timer = setInterval(tick, 1000);
})();

// ---- The sample question's exam timer ticks down like a real 60-minute mock ----
(() => {
  const chip = $("preview-count");
  let left = 41 * 60 + 26; // starts where the live site's sample shows it
  setInterval(() => {
    left = left > 0 ? left - 1 : 60 * 60; // a finished mock starts a fresh hour
    chip.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  }, 1000);
})();

// ---- Type 2027 anywhere (outside a text field) ----
(() => {
  let typed = "";
  document.addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, textarea, [contenteditable]")) return;
    typed = (typed + e.key).slice(-4);
    if (typed === "2027") { typed = ""; celebrate(); }
  });
})();

// ---- Hovering the brand mark makes the gold dot glint ----
document.querySelector(".brand").addEventListener("pointerenter", () => {
  const glint = document.querySelector(".mark-glint");
  glint.style.animation = "none"; void glint.offsetWidth; glint.style.animation = "";
});

// ---- NUET 2027 countdown by city ----
(() => {
  // Official NUET 2027 dates. A city can sit an exam on more than one date.
  const SESSIONS = [
    { date: "2027-02-07", cities: ["Astana", "Kostanay", "Aktau", "Kokshetau", "Ust-Kamenogorsk"] },
    { date: "2027-02-14", cities: ["Almaty", "Shymkent", "Kyzylorda", "Taraz", "Turkistan"] },
    { date: "2027-02-21", cities: ["Almaty", "Atyrau", "Karaganda", "Uralsk"] },
    { date: "2027-02-28", cities: ["Astana", "Pavlodar", "Semey", "Aktobe"] },
  ];
  // Counted to the start of exam day in Astana time (all of Kazakhstan is UTC+5)
  const startOf = (s) => new Date(`${s.date}T00:00:00+05:00`);
  const dayOf = (s) => Number(s.date.slice(8));
  const weekday = (s) => startOf(s).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Asia/Almaty" });
  const sessionsFor = (city) => SESSIONS.map((s, i) => ({ ...s, i })).filter((s) => s.cities.includes(city));
  const CITIES = [...new Set(SESSIONS.flatMap((s) => s.cities))].sort((a, b) => a.localeCompare(b));

  const section = $("nuet");
  const select = $("nuet-city");
  const sessionsBox = $("nuet-sessions");
  const parts = { d: $("nt-d"), h: $("nt-h"), m: $("nt-m"), s: $("nt-s") };
  const pad = (n) => String(n).padStart(2, "0");

  let city = CITIES.includes(store.get("pm-nuet-city")) ? store.get("pm-nuet-city") : "Astana";
  let session = null;

  // The next session that hasn't started yet, or the last one if all have
  const nextSessionFor = (c) => {
    const list = sessionsFor(c);
    return list.find((s) => startOf(s) > Date.now()) || list[list.length - 1];
  };

  select.append(...CITIES.map((c) => new Option(c, c)));

  // Size the picker to the chosen city, so the arrow sits right after the name
  const measure = document.createElement("canvas").getContext("2d");
  const fitSelect = () => {
    const cs = getComputedStyle(select);
    measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    measure.letterSpacing = cs.letterSpacing;
    const w = measure.measureText(select.options[select.selectedIndex].text).width;
    select.style.width = `${Math.ceil(w + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2)}px`;
  };
  window.addEventListener("resize", () => fitSelect());
  document.fonts?.ready.then(() => fitSelect());

  function render() {
    select.value = city;
    $("nuet-title").textContent = "NUET Countdown";
    fitSelect();
    $("nuet-day").textContent = dayOf(session);
    $("nuet-month").textContent = "Feb";
    $("nuet-weekday").textContent = weekday(session);
    $("nuet-when").textContent = `${dayOf(session)} February 2027 · Astana time`;

    // Cities with two dates get a small date switch
    const list = sessionsFor(city);
    sessionsBox.hidden = list.length < 2;
    sessionsBox.replaceChildren(...list.map((s) => {
      const b = el("button", "", `${dayOf(s)} Feb`);
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(s.i === session.i));
      b.addEventListener("click", () => { session = s; render(); });
      return b;
    }));
    tick();
  }

  function choose(c, i) {
    city = c;
    store.set("pm-nuet-city", c);
    session = i == null ? nextSessionFor(c) : { ...SESSIONS[i], i };
    render();
  }

  function tick() {
    const left = startOf(session) - Date.now();
    section.classList.toggle("done", left <= 0);
    if (left <= 0) {
      $("nuet-when").textContent = startOf(session) > Date.now() - 86400000 ? "Exam day is here. Good luck!" : "This exam date has passed.";
      return;
    }
    const sec = Math.floor(left / 1000);
    parts.d.textContent = pad(Math.floor(sec / 86400));
    parts.h.textContent = pad(Math.floor(sec / 3600) % 24);
    parts.m.textContent = pad(Math.floor(sec / 60) % 60);
    parts.s.textContent = pad(sec % 60);
  }

  select.addEventListener("change", () => choose(select.value));

  choose(city);
  setInterval(tick, 1000);
})();

// ---- The site's theme button (theme.js) switches the theme; repaint the seasonal parts with it ----
(() => {
  const meta = document.querySelector('meta[name="theme-color"]');
  const sync = () => { if (meta) meta.content = document.documentElement.dataset.theme === "light" ? "#eef3fb" : "#0a1030"; };
  sync();
  $("theme").addEventListener("click", () => { sync(); Snow.recolor(); });
})();

})();
