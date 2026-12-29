import { el, $, show, parse, inch } from "./dom.js";
import { all, get, put, remove, newId, goodId, setting } from "./store.js";
import { page, base, toast, go, copy, field, danger, wa as waLink } from "./ui.js";
import { me, triesLeft, helperPhone, makeScan } from "./cloud.js";
import { sync, state, addScan, onSync, startSync } from "./sync.js";
import { feedPage, designerPage, look, reportBox } from "./feed.js";
import { signInPage, joinPage, forgotPage, movePage, accountBox, reportsPage, statusText } from "./account.js";
import { MEASURES, ORDER, FEATURES, BLANK, measuresFor, suggest, easeFor, risky, partFor } from "./styles.js";
import { check, NOTES, SIM_ERROR } from "./confidence.js";
import { requestLink, readResult, normalPhone, pack, codeLink } from "./link.js";
import { figure } from "./figure.js";
import { home } from "./home.js";
import { ready, tryOn, sideBySide, instruction } from "./tryon.js";

const unit = () => setting.get("unit", "in");
// Adds the rounded numbers the sheet shows, so body plus ease always equals the cut size.
const cutTo = (b, e, u) => b == null ? "" : show(parse(show(b, u), u) + (parse(show(e, u), u) || 0), u);
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const unitPick = (redraw) => el("div.seg", { role: "group", "aria-label": "Units" }, [["in", "in"], ["cm", "cm"]].map(([v, t]) => el("button", { type: "button", "aria-pressed": String(unit() === v), onclick: () => { setting.set("unit", v); redraw(); } }, t)));

async function shrink(file) {
  const im = new Image(); im.src = URL.createObjectURL(file); await im.decode();
  const q = Math.min(1, 1100 / Math.max(im.naturalWidth, im.naturalHeight)), c = el("canvas", { width: Math.round(im.naturalWidth * q), height: Math.round(im.naturalHeight * q) });
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src); return c.toDataURL("image/jpeg", 0.82);
}

// ---------- clients ----------
const safe = () => (me() ? el("p.hint.sync", { role: "status" }, statusText()) : el("p.hint", {}, "Saved only in this browser. ", el("a", { href: "#signin" }, "Sign in"), " to keep them safe."));
const STATUS = { waiting: "Waiting for scan", scanned: "Ready to check", approved: "Approved" };
async function clients() {
  const jobs = (await all("jobs")).sort((a, b) => b.updated - a.updated);
  if (!jobs.length) return page(el("section.open", {}, el("div", {}, el("h1", {}, "No clients yet"), el("p", {}, "Describe the style, send your client a link, and they scan themselves with their phone. You get a sheet with the sizes that style needs, and a clear mark on any that still need a tape."), el("a.btn", { href: "#new" }, "New client"), el("button.link", { type: "button", onclick: paste }, "I have a results link"), safe()), el("img", { src: "img/form.webp", alt: "", width: 415, height: 1402 })));
  const q = el("input", { id: "q", type: "search", placeholder: "Name or style", "aria-label": "Search clients", oninput: () => draw() }), list = el("ul.jobs");
  const draw = () => { const t = q.value.trim().toLowerCase(), m = jobs.filter((j) => `${j.client} ${j.style}`.toLowerCase().includes(t)); list.replaceChildren(...(m.length ? m.map((j) => el("li", {}, el("a", { href: "#job-" + j.id }, j.photo ? el("img", { src: j.photo, alt: "" }) : el("span.nopic", {}), el("span", {}, el("b", {}, j.client || "Unnamed client"), el("span", {}, j.style || "No style name")), el("span.st." + j.status, {}, STATUS[j.status]), el("time", {}, day(j.updated))))) : [el("li.none", {}, "No client or style matches that search.")])); };
  page(el("div.head", {}, el("h1", {}, "Clients"), el("a.btn", { href: "#new" }, "New client")), el("div.tools", {}, q, el("button.link", { type: "button", onclick: paste }, "Add from a results link")), list, safe()); draw();
}
function paste() {
  const t = el("textarea", { id: "pl", rows: 5 }), err = el("p.err", { role: "alert" });
  page(el("form.narrow", { onsubmit: (e) => { e.preventDefault(); const r = readResult(t.value); if (!r) { err.textContent = "No results link was found in that text. Paste the client's whole message."; return; } receive(r); } }, el("h1", {}, "Add from a results link"), field("Paste the client's message or link", t), err, el("button.btn", {}, "Add results"), el("a.link", { href: "#clients" }, "Cancel")));
}

// ---------- style editor ----------
const describe = (f) => {
  const o = (k) => FEATURES[k][1][f[k]].toLowerCase(), t = [f.top !== "none" && `${o("top")} top`, f.top !== "none" && f.neckline !== "open" && o("neckline"), f.sleeve !== "none" && `${o("sleeve")} sleeves`, f.bottom !== "none" && o("bottom"), o("length"), `${o("fit")} fit`].filter(Boolean).join(", ");
  return t[0].toUpperCase() + t.slice(1);
};
// Shows one summary line each for the style and its measurements. The full choices open only when asked for.
function editor(start) {
  const s = { style: start.style || "", photo: start.photo || "", features: { ...BLANK, ...start.features }, extra: new Set(start.extra), dropped: new Set(start.dropped) }; let touched = !!start.features, known = touched;
  const name = el("input", { id: "style", value: s.style, placeholder: "Off-shoulder gown, long sleeves", maxLength: 120, autocomplete: "off", oninput: () => { s.style = name.value; if (!touched) { const g = suggest(name.value); s.features = g.features; known = g.found; note.textContent = ""; s.extra.clear(); s.dropped.clear(); draw(); } }, onchange: () => { if (s.style.trim() && !known) ask(); } });
  const feats = el("div.feats"), list = el("div.chips"), risk = el("p.risk"), line = el("span"), count = el("span"), note = el("p.hint", { role: "status" });
  const fbox = el("details.fold", {}, el("summary", {}, line, el("b", {}, "Change")), feats), mbox = el("details.fold", {}, el("summary", {}, count, el("b", {}, "Change")), list), both = el("div.folds", {}, fbox, mbox);
  const file = el("input", { id: "ref", type: "file", accept: "image/*", "aria-label": "Reference picture", onchange: async () => { if (!file.files[0]) return; try { s.photo = await shrink(file.files[0]); drawPic(); } catch { toast("That picture could not be opened. Use a JPEG or PNG."); } } });
  const pic = el("div.pic"), drawPic = () => pic.replaceChildren(el("label.add", {}, s.photo ? el("img", { src: s.photo, alt: "Style reference" }) : null, el("span", {}, s.photo ? "Change picture" : "Add a reference picture"), file), s.photo ? el("button.link", { type: "button", onclick: () => { s.photo = ""; file.value = ""; drawPic(); } }, "Remove") : "");
  const need = () => { const m = new Set(measuresFor(s.features)); s.extra.forEach((k) => m.add(k)); s.dropped.forEach((k) => m.delete(k)); return ORDER.filter((k) => m.has(k)); };
  const ask = () => { fbox.open = true; note.textContent = "Cutsheet doesn't know this style yet. Check the choices below, then create the link."; };
  const draw = () => {
    both.hidden = !s.style.trim() && !touched; line.textContent = describe(s.features);
    feats.replaceChildren(...Object.entries(FEATURES).map(([k, [label, opts]]) => el("fieldset", {}, el("legend", {}, label), el("div.opts", {}, Object.entries(opts).map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "f-" + k, value: v, checked: s.features[k] === v, onchange: () => { s.features[k] = v; touched = known = true; s.extra.clear(); s.dropped.clear(); line.textContent = describe(s.features); drawList(); } }), el("span", {}, t)))))));
    drawList();
  };
  const tally = () => { const n = need().length; count.textContent = `${n} ${n === 1 ? "measurement" : "measurements"}`; };
  const drawList = () => {
    const on = new Set(need()); risk.textContent = risky(s.features); risk.hidden = !risk.textContent || both.hidden;
    list.replaceChildren(...ORDER.map((k) => el("label", {}, el("input", { type: "checkbox", checked: on.has(k), onchange: (e) => { const auto = measuresFor(s.features).includes(k); s.extra.delete(k); s.dropped.delete(k); if (e.target.checked && !auto) s.extra.add(k); if (!e.target.checked && auto) s.dropped.add(k); tally(); } }), el("span", {}, MEASURES[k][0])))); tally();
  };
  drawPic(); draw();
  return { s, need, ready: () => { if (known) return true; ask(); known = true; fbox.scrollIntoView({ block: "center" }); return false; }, node: el("div", {}, field("Style", name), note, both, risk, pic) };
}

async function create(from) {
  const saved = await all("styles"), tpl = from ? saved.find((x) => x.id === from) : null, ed = editor(tpl || {});
  const client = el("input", { id: "client", autocomplete: "off", required: true, maxLength: 80 }), designer = el("input", { id: "designer", value: setting.get("designer"), autocomplete: "organization" }), phone = el("input", { id: "phone", inputMode: "tel", value: setting.get("phone"), placeholder: "0803 123 4567" });
  let cut = tpl?.cut || setting.get("cut", "w"); const cuts = el("div.seg.full", { role: "radiogroup", "aria-label": "Cut" }, [["w", "Women's"], ["m", "Men's"]].map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "cut", value: v, checked: cut === v, onchange: () => { cut = v; } }), el("span", {}, t))));
  const keep = el("input", { type: "checkbox", id: "keep" }), err = el("p.err", { role: "alert" }), who = setting.get("designer") || setting.get("phone");
  const me = [field("Your name or label", designer), field("Your WhatsApp number", phone, "So clients can send results straight to you. Outside Nigeria, start with your country code.")];
  const mine = who ? el("details.fold", {}, el("summary", {}, el("span", {}, `From ${who}`), el("b", {}, "Change")), me) : el("div", {}, me);
  page(el("form.narrow", { onsubmit: async (e) => { e.preventDefault(); err.textContent = "";
    if (!ed.s.style.trim()) { err.textContent = "Enter the style, for example “senator” or “off-shoulder gown”."; $("#style").focus(); return; }
    if (!ed.ready()) return; const m = ed.need(); if (!m.length) { err.textContent = "Choose at least one measurement."; return; }
    const ph = normalPhone(phone.value); if (phone.value.trim() && (ph.length < 9 || ph.length > 15)) { if (mine.tagName === "DETAILS") mine.open = true; err.textContent = "Check your WhatsApp number, or leave it empty."; return; }
    setting.set("designer", designer.value.trim()); setting.set("phone", phone.value.trim()); setting.set("cut", cut);
    const now = Date.now(), job = { id: newId(), client: client.value.trim(), style: ed.s.style.trim(), photo: ed.s.photo, features: ed.s.features, cut, measures: m, designer: designer.value.trim(), phone: ph, status: "waiting", created: now, updated: now, tape: {}, ease: {}, notes: "" };
    try { await put("jobs", job); navigator.storage?.persist?.().catch(() => {}); if (keep.checked) await put("styles", { id: newId(), style: job.style, photo: job.photo, features: job.features, extra: [...ed.s.extra], dropped: [...ed.s.dropped], cut: job.cut, created: now }); } catch { err.textContent = "This browser would not save the client. Turn off private browsing or free some space, then try again."; return; }
    go("#job-" + job.id); } },
    el("h1", {}, "New client"), saved.length ? field("Start from", el("select", { id: "tpl", onchange: (e) => create(e.target.value) }, el("option", { value: "" }, "A new style"), saved.map((x) => el("option", { value: x.id, selected: x.id === from }, x.style)))) : null,
    field("Client's name", client), cuts, ed.node, mine, el("label.tick", {}, keep, el("span", {}, "Save this style for next time")), err, el("div.dock", {}, el("button.btn", {}, "Create scan link"))));
}

// ---------- results arriving by link ----------
async function receive(r) {
  let job = r.id && (await get("jobs", r.id)); const now = Date.now();
  if (job?.scan && job.scan.time === r.time) { history.replaceState(null, "", "#job-" + job.id); return sheet(job.id); }
  if (!job) job = { id: goodId(r.id) ? r.id : newId(), client: r.client, style: r.style, photo: "", features: r.features, cut: r.cut, measures: r.measures.length ? r.measures : measuresFor(r.features), designer: "", phone: "", created: now, tape: {}, ease: {}, notes: "" };
  addScan(job, r);
  await put("jobs", job); history.replaceState(null, "", "#job-" + job.id); toast("Results added."); sheet(job.id);
}

// ---------- sheet ----------
async function sheet(id) {
  const j = await get("jobs", id); if (!j) return page(el("section.narrow", {}, el("h1", {}, "That client isn't on this device"), el("p", {}, "If you use an account, sign in to see your clients here. Otherwise records stay in the browser where they were made. Open the client's results link here to add them."), el("a.btn", { href: "#clients" }, "See clients")));
  const save = async () => { j.updated = Date.now(); try { await put("jobs", j); } catch { toast("That change was not saved. Free some space and try again."); } };
  // With an account the link is short and the sizes come back by themselves. Long links get cut off by chat apps.
  const sending = (label, look, own) => {
    const box = el("div.stack", {}, el("p.hint", {}, "Making the link…")), signed = !!me()?.refresh;
    const show = (link, code) => { const msg = `Hello${j.client ? " " + j.client : ""}, please open this link to take your measurements${j.style ? " for your " + j.style : ""}: ${link}\n\nWear something fitted.${code ? ` If it asks for a code, type ${code}.` : " Open it in Chrome or Safari."}`;
      box.replaceChildren(el("a." + look, { href: `https://wa.me/?text=${encodeURIComponent(msg)}`, target: "_blank", rel: "noopener" }, label), el("button.btn.second", { type: "button", onclick: () => copy(link, "Scan link copied.") }, "Copy scan link"), own ? el("a.link", { href: link, target: "_blank", rel: "noopener" }, "Scan on this phone") : "", code ? "" : el("p.hint", {}, "This link is long, and some chat apps cut it off. ", el("a", { href: me() ? "#signin" : "#join" }, me() ? "Sign in again" : "Create an account"), " for a short one that sends the sizes straight back to you.")); };
    const make = async () => { try { const code = await makeScan(id, pack(j)); show(codeLink(code, base()), code); } catch (e) { box.replaceChildren(el("p.err", { role: "alert" }, `The link could not be made. ${e.message}`), el("button.btn", { type: "button", onclick: make }, "Try again")); } };
    if (signed) make(); else show(requestLink(j, base())); return box;
  };
  const kill = () => danger("Delete client", "Tap again to delete for good", async () => { await remove("jobs", id); toast("Client deleted."); go("#clients"); });
  const head = (side) => el("div.head.who", {}, j.photo && el("img", { src: j.photo, alt: "Style reference" }), el("div", {}, el("h1", {}, j.client || "Unnamed client"), el("p", {}, j.style || "No style name")), side);
  if (!j.scan) return page(el("div.narrow", {}, head(), el("p", {}, me()?.refresh ? "Send this link to your client. Their sizes appear here once they have scanned." : "Send this link to your client. When they send their results back, open that message's link here."), sending("Send on WhatsApp", "btn", true), el("p.hint", {}, { upper: "This style only needs the upper body, so the scan goes from the head to mid-thigh.", lower: "This style only needs the lower body, so the scan goes from the shoulders to the feet.", full: "This style needs a full-length scan, head to feet." }[partFor(j.measures)]),
    el("details.fold", {}, el("summary", {}, el("span", {}, `${j.measures.length} measurements`), el("b", {}, "See")), el("p", {}, j.measures.map((k) => MEASURES[k][0]).join(", ") + ".")), el("div.quiet", {}, el("button.link", { type: "button", onclick: paste }, "Paste a results message"), kill())));

  const u = unit(), { values, spread, warn, height, time } = j.scan, res = Object.fromEntries(j.measures.map((k) => [k, check(k, values[k], spread[k], warn, j.features.fit)]));
  const ease = (k) => j.ease[k] ?? easeFor(k, j.features), body = (k) => j.tape[k] ?? values[k], open = (k) => !res[k].ok && j.tape[k] == null;
  const fig = el("aside"), title = el("h2"), approve = el("button.btn", { type: "button", onclick: async () => { j.status = j.status === "approved" ? "scanned" : "approved"; await save(); refresh(); toast(j.status === "approved" ? "Sheet approved." : "Sheet reopened."); } });
  const refresh = () => { const left = j.measures.filter(open); fig.replaceChildren(figure("front", j.measures, new Set(left))); title.textContent = left.length ? `Tape ${left.length === 1 ? "this one" : `these ${left.length}`} before cutting` : "All taped"; title.classList.toggle("todo", !!left.length); approve.textContent = j.status === "approved" ? "Reopen sheet" : left.length ? "Approve anyway" : "Approve sheet"; };
  const hot = (k, on) => fig.querySelector(`[data-k="${k}"]`)?.classList.toggle("hot", on);
  const number = (k, kind, label) => el("input", { id: `${kind === "tape" ? "t" : "e"}-${k}`, inputMode: "decimal", autocomplete: "off", "aria-label": `${MEASURES[k][0]}, ${label}` });
  const row = (k, flagged) => {
    const [label, how] = MEASURES[k], tape = number(k, "tape", "tape measurement"), ez = number(k, "ease", "ease"), sub = el("span.sub"), cut = el("strong.cut"), li = el("li", { onmouseenter: () => hot(k, true), onmouseleave: () => hot(k, false), onfocusin: () => hot(k, true), onfocusout: () => hot(k, false) });
    tape.value = show(j.tape[k], u); ez.value = show(ease(k), u); if (flagged) tape.placeholder = "Tape";
    const paint = () => {
      const gap = j.tape[k] != null && values[k] != null ? j.tape[k] - values[k] : null, why = open(k) && res[k].why.replace(/^Tape this: /, "").replace(/([\d.]+) cm$/, (_, n) => `${show(+n, u)} ${u}`);
      sub.textContent = gap != null ? `Taped. ${Math.abs(gap) < 0.05 ? "Matches the scan" : `Scan was ${show(Math.abs(gap), u)} ${u} ${gap > 0 ? "under" : "over"}`}` : j.tape[k] != null ? "Taped" : flagged ? (values[k] == null ? "Not seen in the scan" : `Scan ${show(values[k], u)}${why ? `, ${why}` : ""}`) : "";
      cut.textContent = cutTo(body(k), ease(k), u) || "–"; li.classList.toggle("unsure", open(k));
    };
    tape.addEventListener("change", async () => { const v = parse(tape.value, u); if (tape.value.trim() && (v == null || v <= 0 || v > 300)) { toast(`Enter ${label.toLowerCase()} as a number.`); tape.value = show(j.tape[k], u); return; } if (v == null) delete j.tape[k]; else j.tape[k] = v; paint(); refresh(); await save(); });
    ez.addEventListener("change", async () => { const v = parse(ez.value, u); if (v == null) delete j.ease[k]; else j.ease[k] = v; ez.value = show(ease(k), u); paint(); await save(); });
    const more = el("div.detail", { id: "d-" + k, hidden: true }, el("p", {}, how + "."), el("div.nums", {}, el("div", {}, el("span", {}, "Scan"), el("b", {}, show(values[k], u) || "None")), flagged ? null : el("label", {}, el("span", {}, "Tape"), tape), el("label", {}, el("span", {}, "Ease"), ez)));
    const btn = el("button.lab", { type: "button", "aria-expanded": "false", "aria-controls": "d-" + k, onclick: () => { more.hidden = !more.hidden; btn.setAttribute("aria-expanded", String(!more.hidden)); } }, el("span", {}, label), sub);
    li.append(el("div.line", {}, btn, flagged ? tape : null, cut), more); paint(); return li;
  };
  // Rows keep their group while you type; taped rows move down the next time the sheet opens.
  const todo = j.measures.filter(open), rest = j.measures.filter((k) => !open(k)), risk = risky(j.features);
  const notes = el("textarea", { id: "notes", rows: 3, maxLength: 4000, value: j.notes || "", onchange: () => { j.notes = notes.value; save(); } });
  const add = el("select", { id: "add", onchange: async () => { if (!add.value) return; j.measures = ORDER.filter((k) => k === add.value || j.measures.includes(k)); await save(); sheet(id); } }, el("option", { value: "" }, "Choose"), ORDER.filter((k) => !j.measures.includes(k)).map((k) => el("option", { value: k }, MEASURES[k][0])));
  const lines = () => [["Measurement", `Body (${u})`, "Source", `Ease (${u})`, `Cut to (${u})`], ...j.measures.map((k) => [MEASURES[k][0], show(body(k), u), j.tape[k] != null ? "tape" : res[k].ok ? "scan" : "scan, check with tape", show(ease(k), u), cutTo(body(k), ease(k), u)])];
  const csv = () => { const safe = (v) => { v = String(v); if (/^[=+\-@\t]/.test(v) && !/^-?[\d.]+$/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }; save_file(`${(j.client || "client").replace(/[^\p{L}\p{N}]+/gu, "-")}-measurements.csv`, "\ufeff" + [["Client", j.client], ["Style", j.style], [], ...lines()].map((r) => r.map(safe).join(",")).join("\r\n"), "text/csv"); };
  const paper = el("div.paper"), draft = () => { const [h, ...b] = lines(); paper.replaceChildren(el("h1", {}, j.client || "Unnamed client"), el("p", {}, `${j.style}. Scanned ${day(time)}.`), el("table.plain", {}, el("thead", {}, el("tr", {}, h.map((t) => el("th", {}, t)))), el("tbody", {}, b.map((r) => el("tr", {}, r.map((t, i) => el(i ? "td" : "th", {}, t)))))), j.notes ? el("p", {}, j.notes) : ""); }; onbeforeprint = draft;
  const caveats = [...new Set(warn)].map((w) => NOTES[w]).filter(Boolean);
  page(head(unitPick(() => sheet(id))), el("div.sheet", {}, el("section", {},
    todo.length ? [title, risk && el("p.hint", {}, risk), el("ul.rows", { "aria-label": "Tape before cutting" }, todo.map((k) => row(k, true)))] : null,
    rest.length ? [el("div.cols", {}, el("h2", {}, todo.length ? "Ready to use" : "All ready to use"), el("span", {}, `Cut to, ${u}`)), el("ul.rows", { "aria-label": "Ready to use" }, rest.map((k) => row(k, false)))] : null,
    el("p.hint", {}, "Sizes include ease. Tap a measurement to see the scan or change it."),
    j.scan.agreed && me()?.share_sizes ? el("div.lesson", {}, el("p", {}, el("b", {}, "This client is helping improve scans."), " Tape bust, waist and hip twice and enter the average, even where the scan looks right."), danger("Stop sharing this client's sizes", "Tap again to stop and remove them", async () => { j.scan.agreed = false; await save(); toast("Their sizes will be removed from the shared ones."); sheet(id); })) : null,
    el("details.fold", { open: !!j.notes }, el("summary", {}, el("span", {}, "Notes"), el("b", {}, "Open")), notes),
    el("details.fold", {}, el("summary", {}, el("span", {}, "More"), el("b", {}, "Open")), el("div.stack", {}, el("button.btn.second", { type: "button", onclick: csv }, "Save spreadsheet (CSV)"), sending("Ask for another scan", "btn.second")), field("Add a measurement", add), el("p.hint", {}, `Scanned ${day(time)}. Height given as ${show(height, u)} ${u}. ${caveats.join(" ")}`), kill())), fig),
    el("div.dock", {}, approve, el("button.btn.second", { type: "button", onclick: () => { draft(); print(); } }, "Print")), paper);
  refresh();
}
function save_file(name, data, type) { const a = el("a", { href: URL.createObjectURL(new Blob([data], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

// ---------- styles ----------
const hanger = () => el("svg.hook", { viewBox: "0 0 230 96", "aria-hidden": "true", fill: "none", stroke: "#0e0f10", "stroke-width": 3, "stroke-linecap": "round" }, el("path", { d: "M115 48V38c0-6 9-8 9-17a10 10 0 0 0-20-1" }), el("path", { d: "M22 78L108 50q7-3 14 0L208 78", "stroke-width": 7, "stroke-linejoin": "round" }), el("path", { d: "M40 74v20M190 74v20", "stroke-width": 9, "stroke-linecap": "butt" }));
async function styles() {
  const s = (await all("styles")).sort((a, b) => b.created - a.created);
  page(el("div.head", {}, el("div", {}, el("h1", {}, "Styles"), s.length ? el("p", {}, me() ? "Tap one to try it on someone or share it." : "Tap one to try it on someone.") : null), el("a.btn", { href: "#add" }, "Add a style")), s.length ? el("div.rail", {}, el("ul.styles", {}, s.map((x) => el("li", {}, el("button.hang", { type: "button", onclick: () => go("#try-" + x.id) }, hanger(), x.photo ? el("img", { src: x.photo, alt: "" }) : figure("front"), el("b", {}, x.style), me() ? el("span.where", {}, x.hidden ? "Removed from the feed" : x.shared ? "On the feed" : "Private") : null), danger("Delete style", "Tap again to delete", async () => { await remove("styles", x.id); styles(); }))))) : [el("div.rail", {}, el("ul.styles", { "aria-hidden": "true" }, el("li", {}, hanger()))), el("p", {}, "Nothing on the rail yet. Add a style with its picture, then see it on a client before you cut.")]);
}

async function addStyle() {
  const ed = editor({}), err = el("p.err", { role: "alert" });
  page(el("form.narrow", { onsubmit: async (e) => { e.preventDefault(); err.textContent = "";
    if (!ed.s.style.trim()) { err.textContent = "Enter the style, for example “senator” or “off-shoulder gown”."; $("#style").focus(); return; }
    if (!ed.s.photo) { err.textContent = "Add a picture of the style. Try-on copies the garment from it."; return; }
    if (!ed.ready()) return;
    const x = { id: newId(), style: ed.s.style.trim(), photo: ed.s.photo, features: ed.s.features, extra: [...ed.s.extra], dropped: [...ed.s.dropped], cut: setting.get("cut", "w"), created: Date.now() };
    try { await put("styles", x); } catch { err.textContent = "This browser would not save the style. Turn off private browsing or free some space, then try again."; return; }
    toast("Style added."); go("#styles"); } }, el("h1", {}, "Add a style"), ed.node, err, el("div.dock", {}, el("button.btn", {}, "Add to the rail"))));
}

// ---------- try-on ----------
// The person's photo and the result stay in memory only, and are gone when this page is left.
async function tryPage(id, ref) {
  const here = location.hash; if (ref) page(el("p.hint", { role: "status" }, "Loading…"));
  const x = ref ? await look(ref).catch((e) => ({ error: e.message })) : await get("styles", id); if (location.hash !== here) return;
  if (x?.error) return page(el("section.narrow", {}, el("h1", {}, "This style could not be loaded"), el("p", {}, x.error), el("button.btn", { type: "button", onclick: route }, "Try again")));
  if (!x && ref) return page(el("section.narrow", {}, el("h1", {}, "This style isn't shared any more"), el("a.btn", { href: "#feed" }, "See the feed")));
  if (!x) return page(el("section.narrow", {}, el("h1", {}, "That style isn't on this device"), el("a.btn", { href: "#styles" }, "See styles")));
  let person = "", out = null, url = ""; const err = el("p.err", { role: "alert" }), ok = el("input", { type: "checkbox", id: "agree" }), result = el("div.result", { role: "status" }), duo = el("div.duo"), act = el("div");
  const pick = (what, set) => { const f = el("input", { type: "file", accept: "image/*", "aria-label": what, onchange: async () => { if (!f.files[0]) return; try { await set(await shrink(f.files[0])); err.textContent = ""; draw(); } catch { err.textContent = "That picture could not be opened. Use a JPEG or PNG."; } } }); return f; };
  const slot = (src, title, hint, set) => el("label.slot", {}, src ? el("img", { src, alt: title }) : el("span.blank", {}, el("b", {}, title), el("span", {}, hint)), el("span.cap", {}, src ? "Change" : "Choose a photo"), pick(title, set)), fixed = (src, title) => el("div.slot.set", {}, el("img", { src, alt: title }));
  const draw = () => duo.replaceChildren(slot(person, "The person", "Head to toe, facing the camera, in fitted clothes", (p) => { person = p; }), ref ? fixed(x.photo, x.style) : slot(x.photo, "The style", "One clear picture of the garment", async (p) => { x.photo = p; await put("styles", x); }));
  const fine = () => { err.textContent = !person ? "Choose a photo of the person first." : !x.photo ? "Add a picture of the style first." : !ok.checked ? "Tick the box to confirm they agreed." : ""; return !err.textContent; };
  const name = `${x.style.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60) || "style"}.jpg`;
  const give = async (b, file, text) => { const f = new File([b], file, { type: "image/jpeg" }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], ...(text ? { text } : {}) }); return; } catch (e) { if (e.name === "AbortError") return; } } save_file(file, b, "image/jpeg"); toast("Picture saved to this device."); };
  const ask = (c) => x.by?.phone ? el("a." + c, { href: waLink(x.by.phone, `Hello ${x.by.name}, I like your ${x.style} on Cutsheet. ${base()}${here}`), target: "_blank", rel: "noopener" }, `Message ${x.by.name}`) : null;
  const make = el("button.btn", { type: "button", onclick: async () => {
    if (!fine()) return; make.disabled = true; make.textContent = "Making the picture…"; result.replaceChildren(el("div.sewing", { "aria-hidden": "true" }), el("p.hint", {}, "This can take up to a minute. Keep this page open."));
    try { const got = await tryOn(ref ? { person, owner: x.owner, id: x.id } : { person, garment: x.photo, style: x.style }); out = got.picture; if (got.left != null) count(got.left); if (!result.isConnected) return; URL.revokeObjectURL(url); url = URL.createObjectURL(out);
      result.replaceChildren(el("div.sewn", {}, el("img", { src: url, alt: `AI preview of ${x.style} on this person` }), el("img.half.a", { src: url, alt: "" }), el("img.half.b", { src: url, alt: "" })), el("p.hint", {}, "This shows the style, not the fit. Check the print and details against your own picture before you send it."), el("div.stack", {}, el("button.btn", { type: "button", onclick: () => give(out, name) }, "Send or save picture"), ref ? ask("btn.second") : el("button.btn.second", { type: "button", onclick: () => create(x.id) }, "Measure them for this"))); make.textContent = "Make another"; result.scrollIntoView({ block: "start" });
    } catch (e) { result.replaceChildren(); err.textContent = e.message; make.textContent = "Show it on them"; if (e.no === "empty" && me()) count(0); }
    make.disabled = false; } }, "Show it on them");
  const free = () => el("ol.steps", {},
    el("li", {}, el("button.btn.second", { type: "button", onclick: async () => { if (!fine()) return; try { await give(await sideBySide(person, x.photo), "for-gemini.jpg"); } catch (e) { err.textContent = e.message; } } }, "Save both pictures as one")),
    el("li", {}, el("button.btn.second", { type: "button", onclick: () => copy(instruction(x.style), "Instruction copied.") }, "Copy the instruction")),
    el("li", {}, el("a.btn", { href: "https://gemini.google.com/app", target: "_blank", rel: "noopener" }, "Open Gemini"), el("p.hint", {}, "Add the picture, paste the instruction and send.")));
  // Who pays: a signed-in designer uses their own try-ons. A visitor uses the designer's, if that designer allows it.
  const left = el("p.hint", { role: "status" }), consent = el("label.tick", {}, ok, el("span", {}, "The person is 18 or over and agreed to their photo going to Google, through Cutsheet, to make this picture. Cutsheet doesn't keep it."));
  const count = (n) => { left.textContent = n ? `${n} ${n === 1 ? "try-on" : "try-ons"} left. Each picture uses one.` : "No try-ons left. Ask the person who runs Cutsheet for more."; make.hidden = !n; };
  const closed = (t, link) => { consent.hidden = true; act.replaceChildren(el("p.hint", {}, t, link)); if (ref) duo.firstChild.remove(), duo.classList.add("one"); };
  // Until pictures are made in the page, a designer asks for one on WhatsApp and it is made by hand.
  const byRequest = (to) => {
    duo.firstChild.remove(); duo.classList.add("one"); consent.lastChild.textContent = "The person is 18 or over, and agreed to their photo being sent on WhatsApp to the person who runs Cutsheet, and to Google, to make this picture.";
    const text = `Hello, please make a try-on for me on Cutsheet.\nFrom: ${me().name}\nStyle: ${x.style}\nI'm sending the person's photo and the style picture next. They are 18 or over and agreed.`;
    act.replaceChildren(el("button.btn", { type: "button", onclick: () => { err.textContent = ok.checked ? "" : "Tick the box to confirm they agreed."; if (ok.checked) open(waLink(to, text), "_blank", "noopener"); } }, "Request a try-on"), el("p.hint", {}, "WhatsApp opens with a message ready. Send it, then attach a full-length photo of the person and your style picture. The try-on is made by hand and sent back to you there."));
  };
  const setUp = async () => {
    act.replaceChildren(el("p.hint", { role: "status" }, "Checking try-on…")); const is = await ready(), on = is && is.ready, n = on && me() ? await triesLeft().catch(() => null) : null; if (location.hash !== here) return;
    if (on === null || (on && me() && n === null)) return act.replaceChildren(el("p.hint", {}, "Try-on needs a connection to Cutsheet's server."), el("button.btn.second", { type: "button", onclick: setUp }, "Try again"));
    if (!on) {
      if (me()?.admin) return act.replaceChildren(...(is.key ? [make, el("p.hint", {}, "Your Google key is saved, but one-tap try-on is still off for everyone else. It switches on after you make one picture here, which needs Google billing. Until then, designers send you requests.")] : []), el("h2", {}, "Make it in the Gemini app"), free());
      if (!me()) return ref ? closed(x.by.phone ? "To see this on yourself, message the designer." : "Try-on isn't open to clients yet.") : closed("Try-on needs an account. ", el("a", { href: "#signin" }, "Sign in"));
      const to = await helperPhone().catch(() => null); if (location.hash !== here) return;
      return to ? byRequest(to) : closed("Try-on isn't open yet.");
    }
    if (me()) { act.replaceChildren(make, left); return count(n); }
    if (!ref) return closed("Try-on needs an account. ", el("a", { href: "#signin" }, "Sign in"));
    if (!x.by.client_tries) return closed(x.by.phone ? "To see this on yourself, message the designer." : "This designer hasn't opened try-on to clients.");
    act.replaceChildren(make);
  };
  draw(); page(el("div.narrow.try", {}, el("h1", {}, x.style), ref ? el("p.byline", {}, "By ", el("a", { href: `#by-${x.by.handle}` }, x.by.name)) : null, duo, ref ? ask("btn.second") : shareBox(x),  consent, err, act, result, ref ? [reportBox(x), el("div.quiet", {}, el("a.link", { href: "#feed" }, "Back to the feed"))] : el("div.quiet", {}, el("button.link", { type: "button", onclick: () => create(x.id) }, "Start a client with this style"), el("a.link", { href: "#styles" }, "Back to styles")))); setUp();
}

// Styles are private until this is used.
function shareBox(x) {
  const box = el("div.share"), link = () => `${base()}#look-${me().id}-${x.id}`;
  const set = async (on) => { x.shared = on; await put("styles", x); await sync(); toast(!on ? "Private again. It is off the feed." : state.error ? "Not shared yet. It will be when Cutsheet can reach the server." : "Shared to the feed."); draw(); };
  const draw = () => {
    if (!me()) return box.replaceChildren(el("p.hint", {}, "Only on this device. ", el("a", { href: "#signin" }, "Sign in"), " to share it on the feed."));
    if (x.hidden) return box.replaceChildren(el("p.risk", {}, "This style was removed from the feed after a report. Only you can see it."));
    if (x.shared) return box.replaceChildren(el("p", {}, el("b", {}, "On the feed. "), "Anyone can see it, with your name", me().phone ? " and WhatsApp number." : "."), el("div.stack", {}, el("button.btn.second", { type: "button", onclick: () => copy(link(), "Style link copied.") }, "Copy link to this style"), el("button.link", { type: "button", onclick: () => set(false) }, "Make it private")));
    const right = el("input", { type: "checkbox", id: "right" }), bad = el("p.err", { role: "alert" });
    box.replaceChildren(el("details.fold", {}, el("summary", {}, el("span", {}, el("b.plain", {}, "Private. "), "Only you can see it."), el("b", {}, "Share")), el("p", {}, me().phone ? "Anyone will be able to see this picture, the style name, your name and your WhatsApp number." : "Anyone will be able to see this picture, the style name and your name. Add your WhatsApp number in Settings so clients can reach you."),
      el("label.tick", {}, right, el("span", {}, "This picture is mine to share, and anyone shown in it is 18 or over and agreed.")), bad, el("button.btn", { type: "button", onclick: () => { bad.textContent = !x.photo ? "Add a picture of the style first." : !right.checked ? "Tick the box to confirm the picture is yours to share." : ""; if (!bad.textContent) set(true); } }, "Share to feed")));
  };
  draw(); return box;
}

// ---------- what the tape says about the scan ----------
async function accuracy() {
  const u = unit(), d = {}; for (const j of await all("jobs")) if (j.scan) for (const k in j.tape) if (j.scan.values[k] != null) (d[k] ??= []).push(j.tape[k] - j.scan.values[k]);
  const rows = ORDER.filter((k) => d[k]).map((k) => { const n = d[k].length, bias = d[k].reduce((a, b) => a + b, 0) / n, off = d[k].reduce((a, b) => a + Math.abs(b), 0) / n; return el("tr", {}, el("th", { scope: "row" }, MEASURES[k][0]), el("td", {}, n), el("td", {}, show(off, u) || "0"), el("td", {}, n < 5 ? "Need 5 or more" : Math.abs(bias) < 0.6 ? "Even" : `Scans ${show(Math.abs(bias), u)} ${bias > 0 ? "under" : "over"}`)); });
  page(el("div.head", {}, el("h1", {}, "Tape check"), unitPick(accuracy)), el("div.wide", {}, el("p", {}, "Every tape value you enter on a sheet is compared with the scan. This is how you learn which scanned sizes to trust for your clients."),
    rows.length ? el("table.plain", {}, el("thead", {}, el("tr", {}, ["Measurement", "Times taped", `Average gap (${u})`, "Pattern"].map((t) => el("th", { scope: "col" }, t)))), el("tbody", {}, rows)) : el("p.risk", {}, "Nothing to compare yet. Scan yourself or a friend, then enter the tape measurements on their sheet."),
    me() && !me().share_sizes ? el("p", {}, "You can also let Cutsheet learn from these gaps. ", el("a", { href: "#settings" }, "Turn it on in Settings"), ".") : null,
    el("details", {}, el("summary", {}, "How precise the scan was in testing"), el("p", {}, "These are average gaps on computer-generated bodies in ideal conditions. Real people, clothes and rooms will be less precise."), el("table.plain", {}, el("tbody", {}, ORDER.map((k) => el("tr", {}, el("th", { scope: "row" }, MEASURES[k][0]), el("td", {}, `${show(SIM_ERROR[k], "cm")} cm`), el("td", {}, `${(SIM_ERROR[k] / inch).toFixed(1)} in`))))))));
}

// ---------- settings ----------
async function settings() {
  const err = el("p.err", { role: "alert" }), file = el("input", { id: "restore", type: "file", accept: "application/json,.json", onchange: async () => {
    try { const o = JSON.parse(await file.files[0].text()); if (o.app !== "cutsheet" || !Array.isArray(o.jobs) || !Array.isArray(o.styles)) throw 0;
      const pic = (x) => { x.photo = typeof x.photo === "string" && x.photo.startsWith("data:image/") ? x.photo : ""; return x; };
      for (const x of o.jobs) if (goodId(x.id) && x.features && Array.isArray(x.measures) && STATUS[x.status]) await put("jobs", pic({ ...x, updated: Date.now(), measures: ORDER.filter((k) => x.measures.includes(k)), tape: x.tape || {}, ease: x.ease || {} }));
      for (const x of o.styles) if (goodId(x.id) && x.features) await put("styles", pic({ ...x, shared: false })); toast("Backup restored."); err.textContent = "";
    } catch { err.textContent = "That file isn't a Cutsheet backup."; } } });
  page(el("div.narrow", {}, el("h1", {}, "Settings"), await accountBox(), el("h2", {}, "Units"), unitPick(settings), el("h2", {}, "Backup file"), el("p", {}, me() ? "Your account already keeps your records. A backup file is a second copy you hold yourself." : "Clients and styles are stored only in this browser. Clearing its data deletes them, and Safari can clear a site you have not opened for a week. Save a backup regularly, or sign in."),
    el("button.btn", { type: "button", onclick: async () => { save_file(`cutsheet-backup-${new Date().toLocaleDateString("en-CA")}.json`, JSON.stringify({ app: "cutsheet", version: 1, jobs: await all("jobs"), styles: await all("styles") }), "application/json"); toast("Backup saved. It holds client details, so keep it private."); } }, "Save a backup"), field("Restore a backup", file, "Clients in the backup replace the same clients here."), err));
}

async function route() {
  const h = location.hash; scrollTo(0, 0); document.body.classList.toggle("home", !h);
  try {
    if (!h) return page(home((await all("jobs").catch(() => [])).length));
    document.querySelectorAll(".bar nav a").forEach((a) => a.toggleAttribute("aria-current", a.hash === h || (a.hash === "#clients" && /^(#clients|#new|#job-|#r\.)/.test(h)) || (a.hash === "#styles" && /^#(add|try-)/.test(h)) || (a.hash === "#feed" && /^#(look-|by-)/.test(h)) || (a.hash === "#settings" && /^#(signin|join|forgot|move|reports)/.test(h))));
    if (h.startsWith("#r.")) { const r = readResult(h); if (r) return await receive(r); page(el("section.narrow", {}, el("h1", {}, "This results link is incomplete"), el("p", {}, "Ask your client to send it again, or paste their whole message."), el("button.btn", { type: "button", onclick: paste }, "Paste the message"))); return; }
    if (h.startsWith("#job-")) return await sheet(h.slice(5));
    if (h.startsWith("#try-")) return await tryPage(h.slice(5));
    if (h.startsWith("#look-")) return await tryPage("", h.slice(6));
    if (h.startsWith("#by-")) return await designerPage(decodeURIComponent(h.slice(4)));
    if (h.startsWith("#join")) return joinPage();
    await ({ "#new": () => create(), "#styles": styles, "#add": addStyle, "#accuracy": accuracy, "#settings": settings, "#feed": feedPage, "#signin": signInPage, "#forgot": forgotPage, "#move": movePage, "#reports": reportsPage }[h] || clients)();
  } catch (e) { console.error(e); page(el("section.narrow", {}, el("h1", {}, "Your clients could not be loaded"), el("p", {}, "This browser is blocking storage. Turn off private browsing, then reload."))); }
}
navigator.serviceWorker?.register("sw.js").catch(() => {});
addEventListener("hashchange", () => { const a = $("#app"); a.classList.remove("turn"); void a.offsetWidth; a.classList.add("turn"); route(); }); route();
// Redraws a list when another device changed it. Never redraws a page someone is typing on.
onSync(async (moved) => { const h = location.hash; if (moved && h.startsWith("#job-") && $(".stack") && !$(".sheet") && (await get("jobs", h.slice(5)).catch(() => null))?.scan && h === location.hash) { toast("Their sizes have arrived."); return route(); } document.querySelectorAll(".sync").forEach((n) => { n.textContent = statusText(); }); if (moved && /^#(clients|styles)$/.test(location.hash) && !document.activeElement?.matches?.("input,textarea,select")) route(); });
const whose = me()?.id; addEventListener("storage", (e) => { if (e.key === "cs.me" && me()?.id !== whose) location.reload(); });
startSync();
