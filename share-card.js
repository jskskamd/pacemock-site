// Share card: after a mock, students can post a story-sized image of their score with a link back to Pacemock.
// pmShareScore({ score, outOf, title, used }) draws the card and opens the phone's share sheet,
// or, where that can't share images (most desktops), a small dialog to download it and copy the link.
(function () {
  const W = 1080;
  const H = 1920;
  const LINK = "https://pacemock.com/?utm_source=share_card&utm_medium=social&utm_campaign=score";
  const SHARE_TEXT = "Мой результат на пробном NUET. Попробуй бесплатно 👉 " + LINK;

  // Same night sky as the site; the stars are fixed, so every card looks the same apart from the numbers
  function sky(ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#13205a");
    bg.addColorStop(0.55, "#0a1030");
    bg.addColorStop(1, "#070b1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W / 2, 760, 40, W / 2, 760, 620);
    glow.addColorStop(0, "rgba(242, 181, 68, .16)");
    glow.addColorStop(1, "rgba(242, 181, 68, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 140; i++) {
      const x = rand() * W;
      const y = rand() * H * 0.82;
      const r = rand() * 2.4 + 0.6;
      ctx.globalAlpha = rand() * 0.6 + 0.25;
      ctx.fillStyle = rand() > 0.85 ? "#ffe7a8" : "#dfe8ff";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Snowy hills at the bottom
    ctx.fillStyle = "#3c5296";
    ctx.beginPath();
    ctx.moveTo(0, H - 170);
    ctx.quadraticCurveTo(W * 0.3, H - 250, W * 0.62, H - 185);
    ctx.quadraticCurveTo(W * 0.85, H - 140, W, H - 210);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    const snow = ctx.createLinearGradient(0, H - 160, 0, H);
    snow.addColorStop(0, "#d9e6ff");
    snow.addColorStop(1, "#9fb6e6");
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(0, H - 100);
    ctx.quadraticCurveTo(W * 0.45, H - 200, W, H - 110);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
  }

  // The logo arc as a gauge: the gold dot climbs it as far as the score goes
  function gauge(ctx, share) {
    const ARC = "M9 34A23 23 0 0 1 46 13A23 23 0 0 1 55 34";
    const scale = 13;
    const left = (W - 64 * scale) / 2;
    const top = 470;
    ctx.save();
    ctx.translate(left, top);
    ctx.scale(scale, scale);
    ctx.lineCap = "round";
    ctx.lineWidth = 7;
    const path = new Path2D(ARC);
    ctx.strokeStyle = "rgba(127, 167, 240, .28)";
    ctx.stroke(path);

    // Measure the arc with an SVG path, so the filled part matches the results screen
    const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
    probe.setAttribute("d", ARC);
    const holder = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    holder.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
    holder.append(probe);
    document.body.append(holder);
    const length = probe.getTotalLength();
    const point = probe.getPointAtLength(Math.max(0.001, share) * length);
    holder.remove();

    if (share > 0) {
      ctx.strokeStyle = "#2f6fe4";
      ctx.setLineDash([share * length, length]);
      ctx.stroke(path);
      ctx.setLineDash([]);
    }
    ctx.fillStyle = "#f2b544";
    ctx.shadowColor = "rgba(242, 181, 68, .8)";
    ctx.shadowBlur = 2.4;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function centered(ctx, text, y, font, color) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.fillText(text, W / 2, y);
  }

  function minutes(ms) {
    if (!ms) return "";
    const m = Math.max(1, Math.round(ms / 60000));
    return `Finished in ${m} min`;
  }

  async function draw({ score, outOf, title, used }) {
    try {
      await Promise.all([
        document.fonts.load('700 200px Inter'),
        document.fonts.load('600 48px Inter'),
        document.fonts.load('italic 600 64px Fraunces'),
      ]);
    } catch (e) { /* system fonts are fine */ }

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    sky(ctx);

    centered(ctx, "PACEMOCK", 230, "700 40px Inter, system-ui, sans-serif", "#a8b3cc");
    centered(ctx, "My NUET mock score", 330, "italic 600 66px Fraunces, Georgia, serif", "#ffe7a8");

    gauge(ctx, Math.min(1, Math.max(0, score / outOf)));

    centered(ctx, `${score}`, 1130, "700 230px Inter, system-ui, sans-serif", "#f2f4f7");
    centered(ctx, `out of ${outOf}`, 1210, "600 50px Inter, system-ui, sans-serif", "#a8b3cc");

    centered(ctx, title.replace(/ & PS /, " & Problem Solving "), 1330, "600 46px Inter, system-ui, sans-serif", "#f2f4f7");
    const time = minutes(used);
    if (time) centered(ctx, time, 1395, "500 38px Inter, system-ui, sans-serif", "#a8b3cc");

    centered(ctx, "Free timed NUET mocks by NU students", 1530, "500 38px Inter, system-ui, sans-serif", "#a8b3cc");
    centered(ctx, "pacemock.com", 1615, "700 64px Inter, system-ui, sans-serif", "#f2b544");

    // A data: URL, because the page's security policy allows data: images but not blob: ones
    const dataUrl = canvas.toDataURL("image/png");
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    return { blob, dataUrl };
  }

  function dialog(url) {
    let box = document.getElementById("share-dialog");
    if (!box) {
      box = document.createElement("dialog");
      box.id = "share-dialog";
      box.className = "confirm share-dialog";
      box.innerHTML = `
        <h2>Share your score</h2>
        <p>Send it to friends, or download the picture for your story.</p>
        <img alt="Your Pacemock score card" id="share-image">
        <div class="confirm-actions">
          <a class="next share-wide" id="share-download" download="pacemock-score.png">Download image</a>
          <a class="previous share-app" id="share-telegram" target="_blank" rel="noopener">Telegram</a>
          <a class="previous share-app" id="share-whatsapp" target="_blank" rel="noopener">WhatsApp</a>
          <button class="previous" id="share-copy" type="button">Copy link</button>
          <button class="previous" id="share-close" type="button">Close</button>
        </div>`;
      document.body.append(box);
      box.querySelector("#share-close").addEventListener("click", () => box.close());
      box.querySelector("#share-download").addEventListener("click", () => window.pmTrack?.("share_card", { method: "download" }));
      box.querySelector("#share-telegram").addEventListener("click", () => window.pmTrack?.("share_card", { method: "telegram" }));
      box.querySelector("#share-whatsapp").addEventListener("click", () => window.pmTrack?.("share_card", { method: "whatsapp" }));
      box.querySelector("#share-copy").addEventListener("click", async (e) => {
        try {
          await navigator.clipboard.writeText(SHARE_TEXT);
          e.target.textContent = "Copied!";
        } catch (err) {
          e.target.textContent = "pacemock.com";
        }
        window.pmTrack?.("share_card", { method: "copy" });
        setTimeout(() => { e.target.textContent = "Copy link"; }, 2000);
      });
    }
    const score = prepared && prepared.data ? `Мой результат на пробном NUET: ${prepared.data.score}/${prepared.data.outOf}. Попробуй бесплатно 👉` : "Попробуй бесплатный пробный NUET 👉";
    box.querySelector("#share-telegram").href = `https://t.me/share/url?url=${encodeURIComponent(LINK)}&text=${encodeURIComponent(score)}`;
    box.querySelector("#share-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(`${score} ${LINK}`)}`;
    box.querySelector("#share-image").src = url;
    box.querySelector("#share-download").href = url;
    box.showModal();
  }

  // Phones only open the share sheet straight after a tap, so the card is drawn as soon as the
  // results appear, and the tap itself only hands the finished picture to the phone.
  let prepared = null;
  const sameScore = (a, b) => a && b && a.score === b.score && a.title === b.title && a.used === b.used;

  window.pmPrepareScore = function (data) {
    if (prepared && sameScore(prepared.data, data)) return prepared;
    prepared = { data, result: null };
    prepared.promise = draw(data).then((result) => {
      const file = new File([result.blob], "pacemock-score.png", { type: "image/png" });
      prepared.result = { ...result, file };
      return prepared.result;
    });
    return prepared;
  };

  function share(result) {
    const { file, dataUrl } = result;
    // Phones and tablets get their own share sheet; laptops get the dialog with Telegram, WhatsApp and download
    const touch = matchMedia("(pointer: coarse)").matches;
    let canShareFile = false;
    try { canShareFile = touch && Boolean(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) {}
    if (!canShareFile) {
      dialog(dataUrl);
      return;
    }
    // Some apps refuse a picture together with text, so a refusal falls back to the dialog
    navigator.share({ files: [file], text: SHARE_TEXT }).then(
      () => window.pmTrack?.("share_card", { method: "native" }),
      (e) => { if (e.name !== "AbortError") dialog(dataUrl); },
    );
  }

  window.pmShareScore = async function (data, button) {
    const job = window.pmPrepareScore(data);
    if (job.result) {
      share(job.result);
      return;
    }
    // Not drawn yet (a very quick tap): wait, then show the dialog, since the tap no longer counts as one
    const label = button ? button.textContent : "";
    if (button) {
      button.disabled = true;
      button.textContent = "Making your card…";
    }
    try {
      const result = await job.promise;
      dialog(result.dataUrl);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = label;
      }
    }
  };

  // The results may already be on screen when this script arrives
  if (window.pmScoreData) window.pmPrepareScore(window.pmScoreData);
})();
