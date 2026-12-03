/* Pacemock · New Year Edition 2027 · exam page (mock.html)
   Adds a few still winter details and gentle snow on the intro and results screens.
   It never touches the exam logic, and nothing moves while a test is running. */

(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const SVG = "http://www.w3.org/2000/svg";

  // ---- A small still scene: the university under snow, with a New Year tree ----
  let sceneCount = 0;
  function winterScene(withSky) {
    const n = ++sceneCount; // unique gradient ids per copy
    const wrap = document.createElement("div");
    wrap.innerHTML = `
<svg class="winter-scene" viewBox="0 0 250 120" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="wsStone${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--w-stone-top)"/><stop offset="1" stop-color="var(--w-stone-bottom)"/></linearGradient>
    <linearGradient id="wsCopper${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3c27a"/><stop offset=".45" stop-color="#c47f34"/><stop offset="1" stop-color="#6e3f14"/></linearGradient>
  </defs>
  ${withSky ? `<g><circle class="ws-star-sky" cx="20" cy="14" r=".9"/><circle class="ws-star-sky" cx="62" cy="26" r=".7"/><circle class="ws-star-sky" cx="196" cy="12" r=".9"/><circle class="ws-star-sky" cx="232" cy="34" r=".7"/><circle class="ws-star-sky" cx="160" cy="22" r=".6"/></g>` : ""}
  <!-- distant city -->
  <g class="ws-city"><rect x="6" y="72" width="16" height="40"/><rect x="24" y="62" width="11" height="50"/><rect x="200" y="70" width="14" height="42"/><rect x="216" y="80" width="22" height="32"/><path d="M178 112 L192 88 L206 112Z"/></g>
  <!-- Nazarbayev University -->
  <g transform="translate(125 108) scale(.42)">
    <g fill="url(#wsStone${n})">
      <rect x="-172" y="-66" width="344" height="66"/><rect x="-180" y="-80" width="46" height="80"/><rect x="134" y="-80" width="46" height="80"/>
      <rect x="-76" y="-124" width="152" height="124"/><rect x="-96" y="-143" width="192" height="17" rx="8.5"/><rect x="-62" y="-155" width="124" height="9" rx="2"/>
    </g>
    <path fill="url(#wsCopper${n})" d="M-60 -154 C-60 -184 -32 -197 0 -198 C32 -197 60 -184 60 -154Z M-171 -80 C-171 -92 -164 -99 -154 -100 C-144 -99 -137 -92 -137 -80Z M137 -80 C137 -92 144 -99 154 -100 C164 -99 171 -92 171 -80Z"/>
    <path class="ws-spire" d="M0 -198 V-222 M-154 -100 V-112 M154 -100 V-112"/>
    <g class="ws-glass"><rect x="-150" y="-52" width="12" height="16"/><rect x="-128" y="-52" width="12" height="16"/><rect x="-106" y="-52" width="12" height="16"/><rect x="94" y="-52" width="12" height="16"/><rect x="116" y="-52" width="12" height="16"/><rect x="138" y="-52" width="12" height="16"/><rect x="-60" y="-42" width="22" height="42"/><rect x="-32" y="-42" width="21" height="42"/><rect x="11" y="-42" width="21" height="42"/><rect x="38" y="-42" width="22" height="42"/></g>
    <g class="ws-panel"><rect x="-66" y="-86" width="24" height="34"/><rect x="-36" y="-86" width="26" height="34"/><rect x="10" y="-86" width="26" height="34"/><rect x="42" y="-86" width="24" height="34"/></g>
    <g class="ws-snow"><path d="M-48 -177 C-40 -190 -21 -199.4 0 -199.8 C21 -199.4 40 -190 48 -177 Q38 -172 28 -177 Q18 -171 8 -176 Q-2 -171 -12 -176 Q-24 -171 -34 -177 Q-42 -173 -48 -177Z"/><rect x="-101" y="-149" width="202" height="4" rx="2"/><rect x="-177" y="-72" width="101" height="4" rx="2"/><rect x="76" y="-72" width="101" height="4" rx="2"/></g>
  </g>
  <!-- New Year tree -->
  <g transform="translate(40 0)">
    <path class="ws-tree" d="M-17 110 L0 72 L17 110Z"/>
    <path class="ws-tree-2" d="M-13 94 L0 62 L13 94Z"/>
    <path class="ws-tree" d="M-9 78 L0 52 L9 78Z"/>
    <path class="ws-snow" d="M-17 110 Q-8 113 0 110 Q8 113 17 110 L16 107.5 Q8 110 0 107.5 Q-8 110 -16 107.5Z M-13 94 Q-6 97 0 94 Q6 97 13 94 L12 92 Q6 94.5 0 92 Q-6 94.5 -12 92Z M-9 78 Q-4 80.5 0 78 Q4 80.5 9 78 L8.4 76.4 Q4 78.4 0 76.4 Q-4 78.4 -8.4 76.4Z"/>
    <circle class="ws-light" cx="-7" cy="100" r="1.4" fill="#f2b544"/><circle class="ws-light" cx="6" cy="102" r="1.4" fill="#e0565b"/><circle class="ws-light" cx="-3" cy="86" r="1.3" fill="#9fd0ff"/><circle class="ws-light" cx="5" cy="84" r="1.3" fill="#f2b544"/><circle class="ws-light" cx="0" cy="68" r="1.2" fill="#e0565b"/>
    <path class="ws-star" d="M0 45.5 L1.6 49.6 L6 49.8 L2.6 52.5 L3.8 56.7 L0 54.3 L-3.8 56.7 L-2.6 52.5 L-6 49.8 L-1.6 49.6Z"/>
  </g>
  <!-- snow drifts -->
  <path class="ws-drift-1" d="M0 106 C40 98 80 112 125 105 S210 98 250 106 V120 H0Z"/>
  <path class="ws-drift-2" d="M0 113 C60 106 120 119 180 111 S230 108 250 112 V120 H0Z"/>
</svg>`;
    const svg = wrap.firstElementChild;
    // point the scene's own fills at this copy's gradients
    svg.querySelectorAll('[fill^="url(#wsStone"]').forEach((e) => e.setAttribute("fill", `url(#wsStone${n})`));
    return svg;
  }

  // ---- Santa hat on the logo in the sidebar ----
  function addHat(svg) {
    if (!svg || svg.querySelector(".santa-hat")) return;
    const g = document.createElementNS(SVG, "g");
    g.setAttribute("class", "santa-hat");
    g.setAttribute("transform", "rotate(-8 40 8)");
    g.innerHTML = `
      <path class="hat-cap" d="M38.5 7.5 C39 -1.5 46.5 -7.5 55 -5 C58.6 -3.9 61 -.6 60.4 2.8 L57.6 4.2 C57 1.4 55 .2 52.6 1.2 L54.5 7.5 Z"/>
      <path class="hat-shade" d="M47 -2.5 C50.5 -4.5 55.5 -4.2 58.4 -1.6"/>
      <rect class="hat-fur" x="36.6" y="5.4" width="19.6" height="5.4" rx="2.7"/>
      <circle class="hat-pom" cx="60.2" cy="4.6" r="2.9"/>`;
    svg.append(g);
  }

  // ---- Gentle snow, only on the intro and results screens ----
  const Snow = (() => {
    const canvas = document.createElement("canvas");
    canvas.className = "winter-snow";
    canvas.setAttribute("aria-hidden", "true");
    const ctx = canvas.getContext("2d");
    let flakes = [], w = 0, h = 0, frame = 0, running = false;
    const light = () => document.documentElement.dataset.theme !== "dark";

    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = innerWidth; h = innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(70, (w * h) / 16000));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        r: .6 + Math.random() * 1.8, vy: .25 + Math.random() * .55,
        sway: Math.random() * 6.3, a: .35 + Math.random() * .5,
      }));
    }
    function step() {
      ctx.clearRect(0, 0, w, h);
      const color = light() ? "120,150,205" : "255,255,255";
      for (const f of flakes) {
        f.sway += .01; f.y += f.vy; f.x += Math.sin(f.sway) * .3;
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
        ctx.beginPath(); ctx.fillStyle = `rgba(${color},${f.a})`;
        ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
      }
      frame = requestAnimationFrame(step);
    }
    function on() {
      if (reduceMotion.matches || store("pm-snow") === "off") return;
      canvas.classList.add("on");
      if (!running) { running = true; frame = requestAnimationFrame(step); }
    }
    function off() {
      canvas.classList.remove("on");
      // stop drawing once the fade-out is done; nothing runs during the test
      setTimeout(() => { if (!canvas.classList.contains("on")) { running = false; cancelAnimationFrame(frame); ctx.clearRect(0, 0, w, h); } }, 900);
    }
    addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => { if (document.hidden) { running = false; cancelAnimationFrame(frame); } else if (canvas.classList.contains("on")) on(); });
    resize();
    return { canvas, on, off };
  })();

  function store(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function greeting(text) {
    const p = document.createElement("p");
    p.className = "winter-greeting";
    p.innerHTML = text;
    return p;
  }

  function setup() {
    const intro = $("intro"), exam = $("exam"), results = $("results");
    if (!intro || !exam) return;

    document.body.append(Snow.canvas);
    addHat(document.querySelector(".side-logo .mark"));

    // Sidebar scene (still)
    const side = $("side");
    if (side && !side.querySelector(".winter-scene")) side.append(winterScene(false));

    // Intro: the scene on top, and a good-luck line under the title
    intro.prepend(winterScene(true));
    intro.querySelector(".results-subject")?.after(greeting("Good luck, and <b>Happy New Year 2027!</b>"));

    // Results: the scene on top and a New Year wish
    if (results) {
      results.prepend(winterScene(true));
      results.querySelector("h1")?.after(greeting("Well done for finishing. <b>Жаңа жылыңызбен!</b>"));
    }

    // Snow follows the screen: on for intro and results, off for the exam and solutions
    const sync = () => {
      const festive = !intro.hidden || (results && !results.hidden);
      festive ? Snow.on() : Snow.off();
    };
    const watch = new MutationObserver(sync);
    [intro, exam, results, $("review")].filter(Boolean).forEach((el) => watch.observe(el, { attributes: true, attributeFilter: ["hidden"] }));
    sync();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup);
  else setup();
})();
