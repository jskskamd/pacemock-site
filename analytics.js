// Pacemock analytics: a thin layer over Google Analytics 4.
// Paste the Measurement ID from GA4 (Admin > Data streams > Web, it looks like G-XXXXXXXXXX).
// It is public by design, not a secret. While it is empty, nothing is loaded or sent.
const GA_ID = "G-BX44BLDZ2J";

(function () {
  const live = location.hostname === "pacemock.com" || location.hostname === "www.pacemock.com";
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };

  // pmTrack("mock_finish", { subject: "math", score: 84 }): safe to call from any page, never throws
  window.pmTrack = function (name, params) {
    try {
      if (live && GA_ID) window.gtag("event", name, params || {});
      else if (!live) console.debug("[analytics]", name, params || {});
    } catch (e) { /* analytics must never break the site */ }
  };

  // Where this visitor first came from, saved with their account when they register (see login.js).
  // A tagged link wins (?src=partner-neo, ?utm_source=telegram&utm_campaign=chat-nis, ?ref=...);
  // otherwise the site they came from, such as t.me or google.com. Only the first visit counts.
  try {
    const params = new URLSearchParams(location.search);
    const tag = (name) => (params.get(name) || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40);
    const source = tag("src") || tag("utm_source");
    let from = "";
    try { from = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""; } catch (e) { /* no referrer */ }
    if (from.endsWith("pacemock.com")) from = "";
    if (!localStorage.getItem("pm-source") && (source || from || tag("ref"))) {
      localStorage.setItem("pm-source", JSON.stringify({
        source: source || from || "direct",
        campaign: tag("utm_campaign"),
        ref: tag("ref"),
        landing: location.pathname.slice(0, 60),
        first_seen: new Date().toISOString().slice(0, 10),
      }));
    }
  } catch (e) { /* storage blocked: no source, nothing breaks */ }

  // Telegram clicks, wherever the link is on the page
  document.addEventListener("click", (e) => {
    const link = e.target.closest && e.target.closest('a[href*="t.me/"]');
    if (link) window.pmTrack("telegram_click", { page: location.pathname });
  });

  if (!live || !/^G-[A-Z0-9]+$/.test(GA_ID)) return;
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
  window.gtag("js", new Date());
  window.gtag("config", GA_ID);
})();
