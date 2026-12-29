// Joining, signing in, the account part of Settings, and the tools for whoever runs Cutsheet.
import { el } from "./dom.js";
import { page, base, toast, go, reload, field, form, copy, danger } from "./ui.js";
import { me, signIn, signOut, join, reset, forgot, erase, saveProfile, resetCode, reports, review, triesLeft, addTries, sharesSizes, scansLearn } from "./cloud.js";
import { unowned, adopt, waiting, wipe, setting } from "./store.js";
import { sync, state } from "./sync.js";
import { normalPhone } from "./link.js";
import { MEASURES } from "./styles.js";
const input = (id, type, more = {}) => el("input", { id, type, ...more });
const phoneOf = (v) => { const p = normalPhone(v); if (v.trim() && (p.length < 9 || p.length > 15)) throw new Error("Check your WhatsApp number, or leave it empty."); return p; };
const inside = async (hello) => { toast(hello); const o = await unowned().catch(() => ({ jobs: [], styles: [] })); sync(); go(o.jobs.length + o.styles.length ? "#move" : "#clients"); };

export function signInPage() {
  const m = me(), email = input("email", "email", { autocomplete: "username", value: m?.email || "" }), pass = input("pass", "password", { autocomplete: "current-password" });
  page(form("Sign in", [field("Email", email), field("Password", pass)], "Sign in", "Signing in…", async () => { if (!email.value.trim() || !pass.value) throw new Error("Enter your email and password."); await signIn(email.value, pass.value); await inside(`Signed in as ${me().name}.`); },
    el("div", {}, el("div.stack", {}, el("a.btn.second", { href: "#join" }, "Create an account")), el("div.quiet", {}, el("a.link", { href: "#forgot" }, "Forgot password")), el("p.hint", {}, "Accounts are for designers. If a designer asked you to scan yourself, ", el("a", { href: "scan.html" }, "enter your scan code"), " instead."))));
}
// The second step of joining and of changing a password: the six digits that were emailed.
function codeStep(title, email, label, busy, done, again) {
  const c = input("code", "text", { inputMode: "numeric", autocomplete: "one-time-code", maxLength: 9 }), said = el("p.hint", { role: "status" });
  const more = el("button.link", { type: "button", onclick: async () => { more.disabled = true; try { await again(); said.textContent = "A new code is on its way. The old one no longer works."; } catch (e) { said.textContent = e.message; } more.disabled = false; } }, "Send another code");
  page(form(title, [el("p", {}, `We sent a 6-digit code to ${email}. It works for 15 minutes. Check spam if you can't see it.`), field("Code", c), said], label, busy, async () => { const v = c.value.replace(/\D/g, ""); if (v.length !== 6) throw new Error("Enter the 6 digits from the email."); await done(v); }, el("div.quiet", {}, more)));
  c.focus();
}
export function joinPage() {
  if (me()?.refresh) return go("#settings");
  const name = input("name", "text", { autocomplete: "organization", maxLength: 60, value: setting.get("designer") }), phone = input("phone", "tel", { autocomplete: "tel", placeholder: "0803 123 4567", value: setting.get("phone") }), email = input("email", "email", { autocomplete: "username" }), pass = input("pass", "password", { autocomplete: "new-password" });
  page(form("Create an account", [field("Your name or label", name), field("WhatsApp number", phone, "Clients see it on the styles you share and when they scan. You can leave it empty."), field("Email", email, "Type it carefully. You sign in with it."), field("Password", pass, "At least 8 characters."),
    el("p.hint", {}, "Your clients, sizes and styles are saved to your account. Other designers can't see them. The person who runs Cutsheet looks after the server, so tell clients their sizes are kept there.")], "Create account", "Creating…", async () => {
    const b = { name: name.value.trim(), phone: phoneOf(phone.value), email: email.value.trim(), password: pass.value }, hello = () => inside(`Welcome, ${me().name}.`);
    if (await join(b)) codeStep("Check your email", b.email, "Finish", "Checking…", async (code) => { await join({ ...b, code }); await hello(); }, () => join(b)); else await hello(); }, el("div.quiet", {}, el("a.link", { href: "#signin" }, "I already have an account"))));
}
export function forgotPage() {
  const email = input("email", "email", { autocomplete: "username" }), pass = input("pass", "password", { autocomplete: "new-password" }), c = input("code", "text", { autocomplete: "off", autocapitalize: "characters", spellcheck: false }), byHand = el("div", { hidden: true }, el("p", {}, "Cutsheet can't send emails yet. Ask the person who runs it for a reset code, then enter it here."), field("Reset code", c));
  page(form("Set a new password", [field("Email", email), field("New password", pass, "At least 8 characters."), byHand], "Continue", "One moment…", async () => {
    const b = { email: email.value.trim(), password: pass.value }, save = async (code) => { await reset({ ...b, code }); await inside("New password saved."); };
    if (!b.email) throw new Error("Enter your email."); if (b.password.length < 8) throw new Error("Use a password of at least 8 characters.");
    if (!byHand.hidden) { if (!c.value.trim()) throw new Error("Enter the reset code."); return save(c.value); }
    if (await forgot(b.email)) codeStep("Check your email", b.email, "Save new password", "Saving…", save, () => forgot(b.email)); else byHand.hidden = false; }, el("div.quiet", {}, el("a.link", { href: "#signin" }, "Back to sign in"))));
}
export async function movePage() {
  const o = await unowned(), n = (k, a, b) => (k ? `${k} ${k === 1 ? a : b}` : ""), what = [n(o.jobs.length, "client", "clients"), n(o.styles.length, "style", "styles")].filter(Boolean).join(" and "); if (!me() || !what) return go("#clients");
  page(form("Add what's on this phone?", [el("p", {}, `This browser holds ${what} saved before you signed in. Add them to ${me().name}'s account if they are yours.`)], "Add to my account", "Adding…", async () => { await adopt(); await sync(); toast("Added to your account."); go("#clients"); }, el("div.quiet", {}, el("a.link", { href: "#clients" }, "Not now"))));
}
export const statusText = () => (!me() ? "" : state.busy ? "Saving to your account…" : state.error ? `${state.left ? `${state.left} not backed up yet. ` : ""}${state.error}` : state.left ? `${state.left} waiting to back up.` : state.at ? "Everything is saved to your account." : "");

export async function accountBox() {
  const m = me(); if (!m) return el("div", {}, el("h2", {}, "Account"), el("p", {}, "Sign in to keep your clients and styles safe if this phone is lost, and to share styles on the feed."), el("div.stack", {}, el("a.btn", { href: "#signin" }, "Sign in"), el("a.btn.second", { href: "#join" }, "Create an account")));
  const o = await unowned().catch(() => ({ jobs: [], styles: [] })), name = input("name", "text", { value: m.name, maxLength: 60 }), phone = input("phone", "tel", { value: m.phone }), about = el("textarea", { id: "about", rows: 2, maxLength: 200, value: m.about || "" });
  const leave = async () => { if (m.refresh) await sync(); if ((await waiting()).length) { if (!out.dataset.sure) { out.dataset.sure = 1; out.textContent = "Sign out and lose unsaved changes"; toast("Some changes are not backed up yet. Connect to the internet first, or tap again to lose them."); return; } } await signOut(); await wipe(m.id); toast("Signed out."); go("#clients"); reload(); };
  const out = el("button.btn.second", { type: "button", onclick: leave }, "Sign out"), link = `${base()}#by-${m.handle}`, pass = input("gone", "password", { autocomplete: "current-password" });
  const tries = el("p", { role: "status" }), open = el("input", { type: "checkbox", id: "clients", checked: !!m.client_tries, onchange: async () => { const v = open.checked; open.disabled = true; try { await saveProfile({ client_tries: v }); toast(v ? "Clients can now try on your shared styles." : "Only you can use your try-ons."); } catch (e) { open.checked = !v; toast(e.message); } open.disabled = false; } });
  const learn = el("input", { type: "checkbox", id: "learn", checked: !!m.share_sizes, disabled: !m.refresh, onchange: async () => { const v = learn.checked; learn.disabled = true; try { await saveProfile({ share_sizes: v }); toast(v ? "Thank you. Clients will be asked if they agree." : "Turned off. The sizes you shared are deleted."); } catch (e) { learn.checked = !v; toast(e.message); } learn.disabled = false; } });
  if (m.refresh) sharesSizes().then((v) => { if (!learn.disabled) learn.checked = v; }).catch(() => {});
  if (m.refresh) triesLeft().then((n) => { tries.textContent = `${n} left. ${n ? "Each picture uses one." : "Ask the person who runs Cutsheet for more."}`; }).catch(() => { tries.textContent = "The number left could not be loaded."; });
  return el("div", {}, el("h2", {}, m.name), el("p", {}, m.email), el("p.hint.sync", { role: "status" }, statusText()), m.refresh ? null : el("a.btn", { href: "#signin" }, "Sign in again"),
    o.jobs.length + o.styles.length ? el("p.risk", {}, "This browser also holds records from before you signed in. ", el("a", { href: "#move" }, "Add them to your account"), ".") : null,
    el("div.folds", {},
      el("details.fold", {}, el("summary", {}, el("span", {}, "Your page"), el("b", {}, "Open")), el("p", {}, "Your shared styles in one place, to send to clients."), el("div.stack", {}, el("a.btn", { href: `#by-${m.handle}` }, "See your page"), el("button.btn.second", { type: "button", onclick: () => copy(link, "Page link copied.") }, "Copy page link"))),
      el("details.fold", { open: true }, el("summary", {}, el("span", {}, "Try-ons"), el("b", {}, "Open")), tries, el("label.tick", {}, open, el("span", {}, "Let clients try on the styles I share. Each picture uses one of my try-ons, up to 5 a day."))),
      el("details.fold", {}, el("summary", {}, el("span", {}, "Help improve Cutsheet"), el("b", {}, "Open")), el("label.tick", {}, learn, el("span", {}, "Share scan and tape sizes from clients who agree.")), el("p.hint", {}, "New scans will ask your client. If they agree, Cutsheet gets the sizes you tape next to what the scan said, with their height, cut, the scan date and how well the scan went. It never gets names, pictures, styles or notes. The sizes stay linked to your account so they can be deleted. Turning this off, or deleting the client, deletes them.")),
      el("details.fold", {}, el("summary", {}, el("span", {}, "Name and WhatsApp"), el("b", {}, "Change")), form("", [field("Your name or label", name), field("WhatsApp number", phone, "Shown on styles you share."), field("About you", about, "One or two lines for your page.")], "Save", "Saving…", async () => { const p = { name: name.value.trim(), phone: phoneOf(phone.value), about: about.value.trim() }; if (p.name.length < 2) throw new Error("Enter your name or label."); await saveProfile(p); toast("Saved."); reload(); })),
      el("details.fold", {}, el("summary", {}, el("span", {}, "Delete account"), el("b", {}, "Open")), form("", [el("p", {}, "This deletes your account, clients, styles and pictures from the server and this browser. It can't be undone."), field("Your password", pass)], "Delete everything", "Deleting…", async () => { if (!pass.value) throw new Error("Enter your password to confirm."); await erase(pass.value); await signOut(); await wipe(m.id); toast("Account deleted."); go("#"); }))),
    out, m.admin ? adminBox() : null);
}
function adminBox() {
  const buyer = input("buyer", "email", { autocomplete: "off" }), many = input("many", "text", { inputMode: "numeric", value: "10" }), done = el("p.hint", { role: "status" });
  const email = input("who", "email", { autocomplete: "off" }), got = el("div");
  const seen = el("div", {}, el("p", {}, "Loading…"));
  scansLearn().then((r) => seen.replaceChildren(r.length ? el("table.plain", {}, el("thead", {}, el("tr", {}, ["", "People", "Tailors", "Average miss", "Scan reads"].map((t) => el("th", { scope: "col" }, t)))), el("tbody", {}, r.map((x) => el("tr", {}, el("th", { scope: "row" }, MEASURES[x.size]?.[0] || x.size), el("td", {}, x.people), el("td", {}, x.tailors), el("td", {}, `${x.off_by} cm`), el("td", {}, x.people < 5 ? "Need 5" : Math.abs(x.gap) < 0.5 ? "Even" : `${Math.abs(x.gap)} cm ${x.gap > 0 ? "small" : "big"}`))))) : el("p", {}, "Nothing yet. It fills up when a tailor turns sharing on, their client agrees, and tape sizes are entered."))).catch((e) => seen.replaceChildren(el("p.err", {}, e.message)));
  return el("div", {}, el("h2", {}, "Running Cutsheet"), el("div.folds", {},
    el("details.fold", {}, el("summary", {}, el("span", {}, "Add try-ons"), el("b", {}, "Open")), form("", [el("p", {}, "Use this after someone has paid you for more."), field("Their email", buyer), field("How many", many)], "Add try-ons", "Adding…", async () => { const k = Number(many.value); done.textContent = ""; if (!Number.isInteger(k) || k < 1 || k > 500) throw new Error("Enter a number from 1 to 500."); const now = await addTries(buyer.value, k); if (now == null) throw new Error("No account uses that email."); done.textContent = `Added ${k}. They now have ${now}.`; buyer.value = ""; }), done),
    el("details.fold", {}, el("summary", {}, el("span", {}, "Reset someone's password"), el("b", {}, "Open")), form("", [el("p", {}, "Make sure it is really them first, for example by calling the number you know. The code lets anyone into their account."), field("Their email", email)], "Make a reset code", "Making…", async () => { const c = await resetCode(email.value); if (!c) throw new Error("No account uses that email."); got.replaceChildren(el("p.code", {}, c), el("p.hint", {}, `They enter it at ${base()}#forgot within 24 hours.`)); }), got)),
    el("details.fold", {}, el("summary", {}, el("span", {}, "How scans compare with the tape"), el("b", {}, "Open")), seen),
    el("a.btn.second", { href: "#reports" }, "Reported styles"));
}
export async function reportsPage() {
  if (!me()?.admin) return go("#settings"); const list = await reports();
  page(el("div.narrow", {}, el("h1", {}, "Reported styles"), list.length ? el("ul.rows", {}, list.map((r) => el("li.report", {}, el("b", {}, r.style), el("p.hint", {}, `By ${r.designer}. ${r.hidden ? "Removed from the feed." : "Still on the feed."}`), r.reasons.map((t) => el("p", {}, `“${t}”`)), el("div.quiet", {}, r.hidden ? null : el("a.link", { href: `#look-${r.owner}-${r.id}` }, "Look at it"), r.hidden ? null : danger("Remove from feed", "Tap again to remove", async () => { await review(r.owner, r.id, true); reload(); }), el("button.link", { type: "button", onclick: async () => { try { await review(r.owner, r.id, false); reload(); } catch (e) { toast(e.message); } } }, r.hidden ? "Put it back" : "It's fine"))))) : el("p", {}, "Nothing has been reported."), el("a.link", { href: "#settings" }, "Back to settings")));
}
