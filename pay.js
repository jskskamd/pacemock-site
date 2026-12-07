// Kaspi payment for an exclusive mock: the buyer transfers by hand and sends their Kaspi name.
// Unlocking the mock in the admin panel or with the bot approves the payment (see the payments SQL, kept outside this public repo).
// A promo code takes a percentage off; the database works out the discount (promo codes SQL, kept outside this public repo),
// and a 100% code unlocks the mock straight away.
const tenge = (amount) => `${amount.toLocaleString("ru-RU")} ₸`;
const PRICE = tenge(PAYMENT.price);

// The latest payment status for each mock this account has paid for
const paymentStatus = new Map();
let payUser = null;
let paying = null;
// The applied promo code, as { code, percent }
let promo = null;

const payEl = (id) => document.getElementById(id);
const isFree = () => promo?.percent === 100;

function payShowError(text) {
  payEl("pay-error").textContent = text;
  payEl("pay-error").hidden = !text;
}

function payShowView(view) {
  payEl("pay-form").hidden = view !== "form";
  payEl("pay-done").hidden = view !== "done";
  payEl("pay-signin").hidden = view !== "signin";
  payPrice(view);
}

// The price with any discount. A free mock needs no transfer, so the Kaspi parts go away.
function payPrice(view = payEl("pay-form").hidden ? "" : "form") {
  const percent = promo ? promo.percent : 0;
  payEl("pay-amount").textContent = isFree() ? "Free" : tenge(Math.round((PAYMENT.price * (100 - percent)) / 100));
  payEl("pay-old").textContent = PRICE;
  payEl("pay-old").hidden = !percent;
  const transfer = view === "form" && !isFree();
  payEl("kaspi").hidden = !transfer;
  payEl("pay-speed").hidden = !transfer;
  payEl("pay-hint").hidden = !transfer;
  payEl("sender-field").hidden = !transfer;
  payEl("pay-submit").textContent = isFree() ? "Unlock for free" : "I've paid, send for review";
}

function promoNote(text, bad) {
  payEl("promo-note").textContent = text;
  payEl("promo-note").hidden = !text;
  payEl("promo-note").classList.toggle("bad", Boolean(bad));
}

async function applyPromo() {
  const code = payEl("promo-code").value.trim().toUpperCase();
  if (!code) return promoNote("Enter a promo code.", true);
  const apply = payEl("promo-apply");
  apply.disabled = true;
  const { data, error } = await db.rpc("promo_percent", { promo: code });
  apply.disabled = false;
  promo = !error && data ? { code, percent: data } : null;
  promoNote(promo ? `${code} · ${promo.percent}% off` : "This code isn't valid on this account. A giveaway code only works on the account it was made for.", !promo);
  payPrice();
}

// What a locked mock says under its name
function lockedNote(mockId) {
  return paymentStatus.get(mockId) === "pending" ? "Payment under review" : `Exclusive · ${PRICE}`;
}

function payShowDone(unlocked) {
  payEl("pay-done-title").textContent = unlocked ? "Unlocked" : "Sent for review";
  payEl("pay-done-text").textContent = unlocked
    ? "Your promo code covers the whole price. The mock is open on this account."
    : "We'll find your transfer by your Kaspi name, usually within a few minutes, and unlock the mock on this account. Refresh this page to open it.";
  payEl("pay-ok").textContent = unlocked ? "Open my mocks" : "Done";
  payEl("pay-ok").dataset.reload = unlocked ? "yes" : "";
  payShowView("done");
}

// note is the locked row's note, updated once the payment is sent.
// extras.what lists what the mock includes; extras.back is where sign-up returns the buyer to.
function openPayment(mockId, title, note, extras = {}) {
  paying = { mockId, note };
  promo = null;
  payEl("promo-code").value = "";
  payEl("promo-row").hidden = true;
  payEl("promo-toggle").hidden = false;
  promoNote("");
  payEl("pay-for").textContent = title;
  payEl("pay-what").replaceChildren(...(extras.what || []).map((line) => Object.assign(document.createElement("li"), { textContent: line })));
  payEl("pay-what").hidden = !extras.what;
  const back = encodeURIComponent(extras.back || "index.html");
  payEl("pay-register").href = `login.html?mode=register&next=${back}`;
  payEl("pay-login").href = `login.html?next=${back}`;
  payShowError("");
  const status = paymentStatus.get(mockId);
  if (payUser && status === "pending") payShowDone(false);
  else payShowView(payUser ? "form" : "signin");
  if (status === "rejected") payShowError("We couldn't find your last transfer for this mock. Check the name and send it again.");
  payEl("pay").showModal();
  window.pmTrack?.("payment_open", { mock: mockId, signed_in: Boolean(payUser) });
}

async function sendPayment(e) {
  e.preventDefault();
  const sender = payEl("sender").value.trim();
  if (!isFree() && sender.length < 2) return payShowError("Enter the name your Kaspi account shows.");

  const submit = payEl("pay-submit");
  const label = submit.textContent;
  payShowError("");
  submit.disabled = true;
  submit.textContent = "Sending…";
  const { data, error } = await db.rpc("send_payment", { mock: paying.mockId, sender: isFree() ? null : sender, promo: promo?.code || null });
  submit.disabled = false;
  submit.textContent = label;

  // 23505: a payment for this mock is already waiting for review
  if (error && error.code !== "23505") {
    if (/promo code/i.test(error.message)) {
      promo = null;
      promoNote("This code can no longer be used.", true);
      payPrice();
      return;
    }
    return payShowError("We couldn't send your payment. Please try again in a minute.");
  }
  const unlocked = data === "approved";
  if (!error) {
    const off = promo ? promo.percent || 0 : 0;
    window.pmTrack?.(unlocked ? "promo_unlock" : "payment_sent", {
      mock: paying.mockId, currency: "KZT", value: Math.round(PAYMENT.price * (100 - off) / 100),
      promo_code: promo?.code || "",
    });
  }
  paymentStatus.set(paying.mockId, unlocked ? "approved" : "pending");
  if (!unlocked) paying.note.textContent = lockedNote(paying.mockId);
  payShowDone(unlocked);
}

async function setupPayment(user) {
  const sheet = payEl("pay");
  let copiedTimer;
  payUser = user;

  payEl("kaspi-phone").textContent = PAYMENT.kaspiPhone;
  payEl("kaspi-to").textContent = `Kaspi · ${PAYMENT.recipient}, Pacemock team`;

  payEl("pay-close").addEventListener("click", () => sheet.close());
  // After a free unlock the page reloads, so the mock shows as open
  payEl("pay-ok").addEventListener("click", (e) => (e.currentTarget.dataset.reload ? location.reload() : sheet.close()));
  // A click on the dimmed backdrop lands on the dialog itself
  sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
  payEl("pay-form").addEventListener("submit", sendPayment);

  payEl("promo-toggle").addEventListener("click", () => {
    payEl("promo-toggle").hidden = true;
    payEl("promo-row").hidden = false;
    payEl("promo-code").focus();
  });
  payEl("promo-apply").addEventListener("click", applyPromo);
  // Enter in the code field applies it instead of sending the form
  payEl("promo-code").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    applyPromo();
  });

  payEl("kaspi-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT.kaspiPhone.replace(/[^\d+]/g, ""));
      payEl("kaspi-copy").textContent = "Copied";
    } catch (e) {
      payEl("kaspi-copy").textContent = "Copy failed";
    }
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => { payEl("kaspi-copy").textContent = "Copy"; }, 1600);
  });

  if (!user) return;
  const { data } = await db.from("payments").select("mock_id, status").order("created_at");
  for (const payment of data || []) paymentStatus.set(payment.mock_id, payment.status);
}
