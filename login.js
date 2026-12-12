const $ = (id) => document.getElementById(id);

const MODES = {
  login: { title: "Log in", submit: "Log in", other: "Register", to: "register" },
  register: { title: "Create your account", submit: "Register", other: "Log in", to: "login" },
  forgot: { title: "Reset your password", submit: "Send reset link", other: "Back to log in", to: "login" },
  reset: { title: "Choose a new password", submit: "Save password" },
};

const pageUrl = (name) => new URL(name, location.href).href;
// After logging in or verifying, go back to a finished mock if one sent you here, otherwise home
const next = new URLSearchParams(location.search).get("next") || "";
// A test finished while signed out rides along as r=…, so it survives the email opening in another browser
const afterLogin = /^mock\.html\?subject=[a-z0-9]+(&r=\d+_[a-h-]+_[0-9a-z]+)?$/.test(next) || /^index\.html\?pay=\d$/.test(next) || next === "account.html" ? next : "index.html";
// Sent here from a finished mock: the free mocks have names, a paid one is "your mock"
const finishedMock = { math: "Math Mock 1", crit: "Critical Thinking Mock 1" }[(/^mock\.html\?subject=([a-z0-9]+)&r=/.exec(next) || [])[1]]
  || (/&r=/.test(next) ? "mock" : "");
let mode = "login";
let pendingEmail = "";

function say(text) {
  $("message").textContent = text;
  $("message").hidden = !text;
}

function setMode(next) {
  mode = next;
  const m = MODES[mode];
  $("title").textContent = m.title;
  $("submit").textContent = m.submit;
  $("switch").textContent = m.other || "";
  $("switch").hidden = !m.other;
  $("forgot").hidden = mode !== "login";
  $("resend").hidden = true;
  $("email-field").hidden = mode === "reset";
  $("email").required = mode !== "reset";
  $("password-field").hidden = mode === "forgot";
  $("password").required = mode !== "forgot";
  $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
  $("password-hint").hidden = mode !== "register" && mode !== "reset";
  $("form").hidden = false;
  $("code-form").hidden = true;
  showContext();
  say("");
}

// Tells a student who just finished a mock that it's kept, and that the account is free
function showContext() {
  const box = $("context");
  box.hidden = !finishedMock || (mode !== "register" && mode !== "login");
  if (box.hidden) return;
  const name = document.createElement("b");
  name.textContent = finishedMock === "mock" ? "Your mock" : `Your ${finishedMock}`;
  box.replaceChildren(name, mode === "register"
    ? " is saved. Create a free account to see your score and the worked solutions."
    : " is saved. Log in to see your score and the worked solutions.");
}

function askToVerify(email, text) {
  pendingEmail = email;
  say(text);
  $("resend").hidden = false;
  // The email has a code as well as the link; typing it here keeps the student in this browser
  $("form").hidden = true;
  $("code-form").hidden = false;
  $("code").value = "";
  $("code").focus();
}

// Where the student first came from (saved by analytics.js), kept on the account so growth can be counted per channel
function signupSource() {
  try {
    const saved = JSON.parse(localStorage.getItem("pm-source") || "null");
    return saved ? { signup_source: saved } : {};
  } catch (e) {
    return {};
  }
}

const actions = {
  async login(email, password) {
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (!error) {
      window.pmTrack?.("login", { method: "email" });
      return location.assign(afterLogin);
    }
    if (/confirm/i.test(error.message)) return askToVerify(email, `Please confirm your email first. Type the code we sent to ${email}, or open the link in that email.`);
    say(/invalid login/i.test(error.message) ? "Wrong email or password." : "We couldn't log you in. Please try again in a minute.");
  },
  async register(email, password) {
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: pageUrl(afterLogin), data: signupSource() },
    });
    if (error) return say(error.message);
    // Supabase returns no identities when the email already has an account
    if (data.user && data.user.identities.length === 0) return say("This email already has an account. Log in instead.");
    window.pmTrack?.("sign_up", { method: "email" });
    askToVerify(email, `We sent a code to ${email}. Type it below, or open the link in the email. Check Spam if it isn't there in a minute.`);
  },
  async forgot(email) {
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: pageUrl("login.html") });
    say(error ? error.message : `If ${email} has an account, a reset link is on its way.`);
  },
  async reset(email, password) {
    const { error } = await db.auth.updateUser({ password });
    if (error) return say(error.message);
    location.assign("index.html");
  },
};

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!db) return say("Accounts aren't available right now. Please try again later.");
  $("submit").disabled = true;
  await actions[mode]($("email").value.trim(), $("password").value);
  $("submit").disabled = false;
});

$("code-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const token = $("code").value.replace(/\D/g, "");
  if (token.length < 6) return say("The code is the row of digits in the email.");
  $("code-submit").disabled = true;
  const { error } = await db.auth.verifyOtp({ email: pendingEmail, token, type: "signup" });
  $("code-submit").disabled = false;
  // Supabase gives one message for a wrong code and an expired one
  if (error) return say("That code didn't work. Check the digits, or press \"Send the email again\" for a new one. A code lasts 1 hour.");
  window.pmTrack?.("email_confirmed", { method: "code" });
  location.assign(afterLogin);
});

$("switch").addEventListener("click", () => setMode(MODES[mode].to));
$("forgot").addEventListener("click", () => setMode("forgot"));
$("resend").addEventListener("click", async () => {
  const { error } = await db.auth.resend({
    type: "signup",
    email: pendingEmail,
    options: { emailRedirectTo: pageUrl(afterLogin) },
  });
  say(error ? error.message : `Sent again to ${pendingEmail}.`);
});

if (db) db.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setMode("reset"); });
setMode(new URLSearchParams(location.search).get("mode") === "register" ? "register" : "login");
