// NUET dates guide: city picker with a live day count. The page's tables work without this script.
(function () {
  const $ = (id) => document.getElementById(id);
  const ru = document.documentElement.lang === "ru";

  const SESSIONS = [
    { date: "2027-02-07", cities: ["Astana", "Kostanay", "Aktau", "Kokshetau", "Ust-Kamenogorsk"] },
    { date: "2027-02-14", cities: ["Almaty", "Shymkent", "Kyzylorda", "Taraz", "Turkistan"] },
    { date: "2027-02-21", cities: ["Almaty", "Atyrau", "Karaganda", "Uralsk"] },
    { date: "2027-02-28", cities: ["Astana", "Pavlodar", "Semey", "Aktobe"] },
  ];
  const RU = {
    Astana: "Астана", Kostanay: "Костанай", Aktau: "Актау", Kokshetau: "Кокшетау", "Ust-Kamenogorsk": "Усть-Каменогорск",
    Almaty: "Алматы", Shymkent: "Шымкент", Kyzylorda: "Кызылорда", Taraz: "Тараз", Turkistan: "Туркестан",
    Atyrau: "Атырау", Karaganda: "Караганда", Uralsk: "Уральск", Pavlodar: "Павлодар", Semey: "Семей", Aktobe: "Актобе",
  };
  const name = (c) => (ru ? RU[c] : c);
  const locale = ru ? "ru-RU" : "en-GB";
  // Counted to the start of exam day in Astana time (all of Kazakhstan is UTC+5)
  const startOf = (s) => new Date(`${s.date}T00:00:00+05:00`);
  const longDate = (s) => startOf(s).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Almaty" });
  const shortDate = (s) => startOf(s).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "Asia/Almaty" });
  const sessionsFor = (c) => SESSIONS.filter((s) => s.cities.includes(c));
  const CITIES = [...new Set(SESSIONS.flatMap((s) => s.cities))].sort((a, b) => name(a).localeCompare(name(b), locale));

  function daysWord(n) {
    if (!ru) return n === 1 ? "day" : "days";
    const t = n % 10, h = n % 100;
    if (t === 1 && h !== 11) return "день";
    if (t >= 2 && t <= 4 && (h < 12 || h > 14)) return "дня";
    return "дней";
  }

  const select = $("city");
  if (select) {
    let saved = null;
    try { saved = localStorage.getItem("pm-nuet-city"); } catch (e) {}
    select.replaceChildren(...CITIES.map((c) => new Option(name(c), c)));
    select.value = CITIES.includes(saved) ? saved : "Astana";

    const render = () => {
      const city = select.value;
      const list = sessionsFor(city);
      const today = Date.now();
      const next = list.find((s) => startOf(s).getTime() + 86400000 > today) || list[list.length - 1];
      // Whole days, the same as the homepage clock shows
      const ms = startOf(next) - today;
      const left = Math.floor(ms / 86400000);
      $("count-date").textContent = longDate(next);
      $("count-left").innerHTML = "";
      const b = document.createElement("b");
      if (ms > 0 && left < 1) {
        $("count-left").textContent = ru ? "Экзамен уже завтра!" : "The exam is tomorrow!";
      } else if (ms > 0) {
        b.textContent = `${left} ${daysWord(left)}`;
        $("count-left").append(ru ? "До экзамена: " : "", b, ru ? "" : " to go");
      } else if (ms > -86400000) {
        $("count-left").textContent = ru ? "Экзамен сегодня. Удачи!" : "Exam day is here. Good luck!";
      } else {
        $("count-left").textContent = ru ? "Эта дата уже прошла." : "This date has passed.";
      }
      const other = list.filter((s) => s !== next);
      $("count-also").hidden = !other.length;
      if (other.length) {
        $("count-also").textContent = ru
          ? `В городе ${name(city)} NUET проходит и ${other.map(shortDate).join(", ")}.`
          : `${name(city)} also has a session on ${other.map(shortDate).join(", ")}.`;
      }
      document.querySelectorAll("[data-date]").forEach((row) => {
        row.classList.toggle("is-next", row.dataset.date === next.date);
      });
    };
    select.addEventListener("change", () => {
      try { localStorage.setItem("pm-nuet-city", select.value); } catch (e) {}
      window.pmTrack?.("guide_city_pick", { city: select.value });
      render();
    });
    render();
  }

  if (typeof setupThemeButton === "function" && $("theme")) setupThemeButton($("theme"));
  document.querySelectorAll("[data-cta]").forEach((a) => {
    a.addEventListener("click", () => window.pmTrack?.("guide_cta_click", { cta: a.dataset.cta, lang: ru ? "ru" : "en" }));
  });
})();
