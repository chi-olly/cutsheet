import { el, $, show, parse, inch } from "./dom.js";
import { all, get, put, remove, newId, setting } from "./store.js";
import { MEASURES, ORDER, FEATURES, BLANK, measuresFor, suggest, easeFor, risky } from "./styles.js";
import { check, NOTES, SIM_ERROR } from "./confidence.js";
import { requestLink, readResult, normalPhone } from "./link.js";
import { figure } from "./figure.js";

const app = $("#app"), page = (...k) => { app.replaceChildren(...k.flat(9).filter(Boolean)); };
const unit = () => setting.get("unit", "in"), base = () => location.href.split("#")[0];
let timer; const toast = (t) => { $("#toast").textContent = t; clearTimeout(timer); timer = setTimeout(() => ($("#toast").textContent = ""), 5000); };
const go = (h) => { if (location.hash === h) route(); else location.hash = h; };
// Adds the rounded numbers the sheet shows, so body plus ease always equals the cut size.
const cutTo = (b, e, u) => b == null ? "" : show(parse(show(b, u), u) + (parse(show(e, u), u) || 0), u);
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast("Copying is blocked here. Select the link and copy it by hand."); } };
const field = (label, input, hint) => el("div.field", {}, el("label", { htmlFor: input.id }, label), input, hint && el("p.hint", {}, hint));
const unitPick = (redraw) => el("div.seg", { role: "group", "aria-label": "Units" }, [["in", "Inches"], ["cm", "Centimetres"]].map(([v, t]) => el("button", { type: "button", "aria-pressed": String(unit() === v), onclick: () => { setting.set("unit", v); redraw(); } }, t)));
// Two-step button, so one stray tap never deletes a client.
const danger = (label, sure, fn) => { const b = el("button.link.red", { type: "button", onclick: () => { if (b.dataset.arm) return fn(); b.dataset.arm = 1; b.textContent = sure; setTimeout(() => { delete b.dataset.arm; b.textContent = label; }, 4000); } }, label); return b; };

async function shrink(file) {
  const im = new Image(); im.src = URL.createObjectURL(file); await im.decode();
  const q = Math.min(1, 1100 / Math.max(im.naturalWidth, im.naturalHeight)), c = el("canvas", { width: Math.round(im.naturalWidth * q), height: Math.round(im.naturalHeight * q) });
  c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src); return c.toDataURL("image/jpeg", 0.82);
}

// ---------- clients ----------
const STATUS = { waiting: "Waiting for scan", scanned: "Ready to check", approved: "Approved" };
async function clients() {
  const jobs = (await all("jobs")).sort((a, b) => b.updated - a.updated);
  if (!jobs.length) return page(el("section.open", {}, el("div", {}, el("h1", {}, "Measure clients without the visit"), el("p", {}, "Describe the style, send your client a link, and they scan themselves with their phone. You get a sheet with the sizes that style needs, and a clear mark on any that still need a tape."), el("a.btn", { href: "#new" }, "New client"), el("button.link", { type: "button", onclick: paste }, "I have a results link")), figure("front", ["shoulder", "bust", "waist", "hip", "sleeve", "outseam", "thigh"], new Set(["bust"]))));
  const q = el("input", { id: "q", type: "search", placeholder: "Name or style", "aria-label": "Search clients", oninput: () => draw() }), list = el("ul.jobs");
  const draw = () => { const t = q.value.trim().toLowerCase(), m = jobs.filter((j) => `${j.client} ${j.style}`.toLowerCase().includes(t)); list.replaceChildren(...(m.length ? m.map((j) => el("li", {}, el("a", { href: "#job-" + j.id }, j.photo ? el("img", { src: j.photo, alt: "" }) : el("span.nopic", {}), el("span", {}, el("b", {}, j.client || "Unnamed client"), el("span", {}, j.style || "No style name")), el("span.st." + j.status, {}, STATUS[j.status]), el("time", {}, day(j.updated))))) : [el("li.none", {}, "No client or style matches that search.")])); };
  page(el("div.head", {}, el("h1", {}, "Clients"), el("a.btn", { href: "#new" }, "New client")), el("div.tools", {}, q, el("button.link", { type: "button", onclick: paste }, "Add from a results link")), list); draw();
}
function paste() {
  const t = el("textarea", { id: "pl", rows: 5 }), err = el("p.err", { role: "alert" });
  page(el("form.narrow", { onsubmit: (e) => { e.preventDefault(); const r = readResult(t.value); if (!r) { err.textContent = "No results link was found in that text. Paste the client's whole message."; return; } receive(r); } }, el("h1", {}, "Add from a results link"), field("Paste the client's message or link", t), err, el("button.btn", {}, "Add results"), el("a.link", { href: "#clients" }, "Cancel")));
}

// ---------- style editor, shared by new requests and saved styles ----------
function editor(start) {
  const s = { style: start.style || "", photo: start.photo || "", features: { ...BLANK, ...start.features }, extra: new Set(start.extra), dropped: new Set(start.dropped) }; let touched = !!start.features;
  const name = el("input", { id: "style", value: s.style, placeholder: "Off-shoulder mermaid gown, long sleeves", oninput: () => { s.style = name.value; if (!touched) { const g = suggest(name.value); s.features = g.features; note.textContent = name.value.trim().length < 3 ? "" : g.found ? "Features filled in from the name. Check them against your reference." : "This name isn't one Cutsheet knows. Choose the features below."; draw(); } } });
  const note = el("p.hint", { role: "status" }), pic = el("div.pic"), feats = el("div.feats"), list = el("div.chips"), risk = el("p.risk");
  const file = el("input", { id: "ref", type: "file", accept: "image/*", onchange: async () => { if (!file.files[0]) return; try { s.photo = await shrink(file.files[0]); drawPic(); } catch { toast("That picture could not be opened. Use a JPEG or PNG."); } } });
  const drawPic = () => pic.replaceChildren(...(s.photo ? [el("img", { src: s.photo, alt: "Style reference" }), el("button.link", { type: "button", onclick: () => { s.photo = ""; file.value = ""; drawPic(); } }, "Remove picture")] : []));
  const need = () => { const m = new Set(measuresFor(s.features)); s.extra.forEach((k) => m.add(k)); s.dropped.forEach((k) => m.delete(k)); return ORDER.filter((k) => m.has(k)); };
  const draw = () => {
    feats.replaceChildren(...Object.entries(FEATURES).map(([k, [label, opts]]) => el("fieldset", {}, el("legend", {}, label), el("div.opts", {}, Object.entries(opts).map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "f-" + k, value: v, checked: s.features[k] === v, onchange: () => { s.features[k] = v; touched = true; note.textContent = ""; s.extra.clear(); s.dropped.clear(); drawList(); } }), el("span", {}, t)))))));
    drawList();
  };
  const drawList = () => {
    const on = new Set(need()); risk.textContent = risky(s.features); risk.hidden = !risk.textContent;
    list.replaceChildren(...ORDER.map((k) => el("label", {}, el("input", { type: "checkbox", checked: on.has(k), onchange: (e) => { const auto = measuresFor(s.features).includes(k); s.extra.delete(k); s.dropped.delete(k); if (e.target.checked && !auto) s.extra.add(k); if (!e.target.checked && auto) s.dropped.add(k); tally(); } }), el("span", {}, MEASURES[k][0])))); tally();
  };
  const count = el("p.hint"); const tally = () => { const n = need().length; count.textContent = `${n} ${n === 1 ? "measurement" : "measurements"} on the sheet. Tap to add or remove.`; };
  drawPic(); draw();
  return { s, need, node: el("div.editor", {}, field("Style name", name), note, el("div.field", {}, el("label", { htmlFor: "ref" }, "Reference picture (optional)"), file, pic, el("p.hint", {}, "Stays on this device. It appears beside the measurements and is not sent to the client.")), feats, risk, el("h2", {}, "Measurements for this style"), count, list) };
}

async function create(from) {
  const saved = await all("styles"), tpl = from ? saved.find((x) => x.id === from) : null, ed = editor(tpl || {});
  const client = el("input", { id: "client", autocomplete: "off", required: true }), designer = el("input", { id: "designer", value: setting.get("designer"), autocomplete: "organization" }), phone = el("input", { id: "phone", inputMode: "tel", value: setting.get("phone"), placeholder: "0803 123 4567" });
  const cut = el("select", { id: "cut" }, el("option", { value: "w" }, "Women's cut (bust)"), el("option", { value: "m" }, "Men's cut (chest)")), keep = el("input", { type: "checkbox", id: "keep" }), err = el("p.err", { role: "alert" });
  if (tpl) cut.value = tpl.cut;
  page(el("form.narrow", { onsubmit: async (e) => { e.preventDefault(); const m = ed.need();
    if (!m.length) { err.textContent = "Choose at least one measurement."; return; }
    const ph = normalPhone(phone.value); if (phone.value.trim() && (ph.length < 9 || ph.length > 15)) { err.textContent = "Check your WhatsApp number, or leave it empty."; return; }
    setting.set("designer", designer.value.trim()); setting.set("phone", phone.value.trim());
    const now = Date.now(), job = { id: newId(), client: client.value.trim(), style: ed.s.style.trim(), photo: ed.s.photo, features: ed.s.features, cut: cut.value, measures: m, designer: designer.value.trim(), phone: ph, status: "waiting", created: now, updated: now, tape: {}, ease: {}, notes: "" };
    try { await put("jobs", job); navigator.storage?.persist?.().catch(() => {}); if (keep.checked) await put("styles", { id: newId(), style: job.style || "Unnamed style", photo: job.photo, features: job.features, extra: [...ed.s.extra], dropped: [...ed.s.dropped], cut: job.cut, created: now }); } catch { err.textContent = "This browser would not save the client. Turn off private browsing or free some space, then try again."; return; }
    go("#job-" + job.id); } },
    el("h1", {}, "New client"), saved.length ? field("Start from a saved style", el("select", { id: "tpl", onchange: (e) => create(e.target.value) }, el("option", { value: "" }, "Describe a new style"), saved.map((x) => el("option", { value: x.id, selected: x.id === from }, x.style)))) : null,
    field("Client's name", client), field("Cut", cut), ed.node, field("Your name or label", designer, "Your client sees this on the scan page."), field("Your WhatsApp number", phone, "Lets your client send the results straight back to you. Outside Nigeria, start with your country code."),
    el("label.tick", {}, keep, el("span", {}, "Save this style to use again")), err, el("button.btn", {}, "Create scan link"), el("a.link", { href: "#clients" }, "Cancel")));
}

// ---------- results arriving by link ----------
async function receive(r) {
  let job = r.id && (await get("jobs", r.id)); const now = Date.now();
  if (job?.scan && job.scan.time === r.time) { history.replaceState(null, "", "#job-" + job.id); return sheet(job.id); }
  if (!job) job = { id: r.id || newId(), client: r.client, style: r.style, photo: "", features: r.features, cut: r.cut, measures: r.measures.length ? r.measures : measuresFor(r.features), designer: "", phone: "", created: now, tape: {}, ease: {}, notes: "" };
  if (!job.client) job.client = r.client;
  job.scan = { values: r.values, spread: r.spread, warn: r.warn, height: r.height, time: r.time }; job.status = "scanned"; job.updated = now;
  await put("jobs", job); history.replaceState(null, "", "#job-" + job.id); toast("Results added."); sheet(job.id);
}

// ---------- sheet ----------
async function sheet(id) {
  const j = await get("jobs", id); if (!j) return page(el("section.narrow", {}, el("h1", {}, "That client isn't on this device"), el("p", {}, "Client records stay in the browser where they were made. Open the client's results link here to add them."), el("a.btn", { href: "#clients" }, "See clients")));
  const save = async () => { j.updated = Date.now(); try { await put("jobs", j); } catch { toast("That change was not saved. Free some space and try again."); } };
  const link = requestLink(j, base()), msg = `Hello${j.client ? " " + j.client : ""}, please use this link to take your measurements${j.style ? " for your " + j.style : ""}. Open it in Chrome or Safari and wear something fitted. ${link}`;
  const sendRow = () => el("div.send", {}, el("a.btn", { href: `https://wa.me/?text=${encodeURIComponent(msg)}`, target: "_blank", rel: "noopener" }, j.scan ? "Ask for another scan" : "Send link on WhatsApp"), el("button.btn.second", { type: "button", onclick: () => copy(link, "Scan link copied.") }, "Copy scan link"), j.scan ? null : el("a.link", { href: link, target: "_blank", rel: "noopener" }, "Open the scan here"));
  const head = el("div.head", {}, el("div", {}, el("h1", {}, j.client || "Unnamed client"), el("p", {}, j.style || "No style name")), j.scan ? unitPick(() => sheet(id)) : null);
  const more = el("div.more", {}, danger("Delete client", "Tap again to delete for good", async () => { await remove("jobs", id); toast("Client deleted."); go("#clients"); }));
  if (!j.scan) return page(head, el("div.sheet", {}, el("aside", {}, j.photo && el("img.ref", { src: j.photo, alt: "Style reference" }), figure("front", j.measures)), el("section", {}, el("h2", {}, "Send the scan link"), el("p", {}, "Your client opens it on their phone, scans, and sends back a results link. Open that link in this browser and the sheet fills in."), sendRow(), el("h2", {}, "It will measure"), el("ul.need", {}, j.measures.map((k) => el("li", {}, MEASURES[k][0]))), el("button.link", { type: "button", onclick: paste }, "I have a results link"), more)));

  const u = unit(), { values, spread, warn, height, time } = j.scan, res = Object.fromEntries(j.measures.map((k) => [k, check(k, values[k], spread[k], warn, j.features.fit)]));
  const flagged = () => new Set(j.measures.filter((k) => !res[k].ok && j.tape[k] == null)), fig = el("div"), sum = el("p.sum", { role: "status" }), approve = el("button.btn", { type: "button", onclick: async () => { j.status = j.status === "approved" ? "scanned" : "approved"; await save(); refresh(); toast(j.status === "approved" ? "Sheet approved." : "Sheet reopened."); } });
  const refresh = () => { const f = flagged(); fig.replaceChildren(figure("front", j.measures, f)); sum.textContent = f.size ? `${f.size} of ${j.measures.length} measurements should be taped before you cut. Scans are not precise enough on these for a ${j.features.fit} fit.` : "Every measurement on this sheet is taped or within range for this fit."; sum.className = f.size ? "sum todo" : "sum"; approve.textContent = j.status === "approved" ? "Reopen sheet" : f.size ? "Approve anyway" : "Approve sheet"; };
  const rows = j.measures.map((k) => {
    const [label, how] = MEASURES[k], ease = () => j.ease[k] ?? easeFor(k, j.features), body = () => j.tape[k] ?? values[k];
    const cut = el("td.cut", { "data-l": "Cut to" }), tr = el("tr", { onmouseenter: () => hot(k, true), onmouseleave: () => hot(k, false), onfocusin: () => hot(k, true), onfocusout: () => hot(k, false) });
    const tape = el("input", { id: "t-" + k, inputMode: "decimal", value: show(j.tape[k], u), "aria-label": `${label}, tape measurement`, onchange: async () => { const v = parse(tape.value, u); if (tape.value.trim() && (v == null || v <= 0 || v > 300)) { toast(`Enter ${label.toLowerCase()} as a number.`); tape.value = show(j.tape[k], u); return; } if (v == null) delete j.tape[k]; else j.tape[k] = v; paint(); refresh(); await save(); } });
    const ez = el("input", { id: "e-" + k, inputMode: "decimal", value: show(ease(), u), "aria-label": `${label}, ease`, onchange: async () => { const v = parse(ez.value, u); if (v == null) delete j.ease[k]; else j.ease[k] = v; ez.value = show(ease(), u); paint(); await save(); } });
    const why = el("p.why"), state = el("span.tag");
    const paint = () => { const need = !res[k].ok && j.tape[k] == null; tr.className = need ? "flag" : ""; state.textContent = j.tape[k] != null ? "Taped" : need ? "Tape" : ""; state.hidden = !state.textContent; const gap = j.tape[k] != null && values[k] != null ? j.tape[k] - values[k] : null; why.textContent = gap != null ? (Math.abs(gap) < 0.05 ? "Matches the scan" : `Scan was ${show(Math.abs(gap), u) || 0} ${u} ${gap > 0 ? "under" : "over"}`) : need ? res[k].why.replace(/([\d.]+) cm$/, (_, n) => `${show(+n, u)} ${u}`) : ""; cut.textContent = body() == null ? "" : cutTo(body(), ease(), u); };
    tr.append(el("th", { scope: "row" }, el("span.lab", {}, label, state), el("details", {}, el("summary", {}, "How to tape it"), how), why), el("td", { "data-l": "Scan" }, values[k] == null ? "None" : show(values[k], u)), el("td", { "data-l": "Tape" }, tape), el("td", { "data-l": "Ease" }, ez), cut); paint(); return tr;
  });
  const hot = (k, on) => fig.querySelector(`[data-k="${k}"]`)?.classList.toggle("hot", on);
  const notes = el("textarea", { id: "notes", rows: 3, value: j.notes || "", onchange: () => { j.notes = notes.value; save(); } });
  const add = el("select", { id: "add", onchange: async () => { if (!add.value) return; j.measures = ORDER.filter((k) => k === add.value || j.measures.includes(k)); await save(); sheet(id); } }, el("option", { value: "" }, "Choose"), ORDER.filter((k) => !j.measures.includes(k)).map((k) => el("option", { value: k }, MEASURES[k][0])));
  const lines = () => [["Measurement", `Body (${u})`, "Source", `Ease (${u})`, `Cut to (${u})`], ...j.measures.map((k) => { const b = j.tape[k] ?? values[k], e = j.ease[k] ?? easeFor(k, j.features); return [MEASURES[k][0], show(b, u), j.tape[k] != null ? "tape" : res[k].ok ? "scan" : "scan, check with tape", show(e, u), cutTo(b, e, u)]; })];
  const csv = () => { const safe = (v) => { v = String(v); if (/^[=+\-@\t]/.test(v) && !/^-?[\d.]+$/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }; save_file(`${(j.client || "client").replace(/[^\p{L}\p{N}]+/gu, "-")}-measurements.csv`, "\ufeff" + [["Client", j.client], ["Style", j.style], [], ...lines()].map((r) => r.map(safe).join(",")).join("\r\n"), "text/csv"); };
  const warnRisk = risky(j.features);
  page(head, el("div.sheet", {}, el("aside", {}, j.photo && el("img.ref", { src: j.photo, alt: "Style reference" }), fig, el("p.hint", {}, `Scanned ${day(time)}. Height given as ${show(height, u)} ${u}.`)),
    el("section", {}, sum, warnRisk && el("p.risk", {}, warnRisk), warn.some((w) => NOTES[w]) ? el("ul.notes", {}, warn.map((w) => NOTES[w] && el("li", {}, NOTES[w]))) : null,
      el("table.main", {}, el("thead", {}, el("tr", {}, ["Measurement", "Scan", "Tape", "Ease", "Cut to"].map((t) => el("th", { scope: "col" }, t)))), el("tbody", {}, rows)),
      el("p.hint", {}, `All sizes in ${u === "in" ? "inches" : "centimetres"}. Scans are estimates. A tape value replaces the scan. Ease is a starting suggestion, so change it to suit your fabric and block.`),
      field("Add a measurement", add), field("Notes", notes), el("div.send", {}, approve, el("button.btn.second", { type: "button", onclick: () => print() }, "Print"), el("button.btn.second", { type: "button", onclick: csv }, "Save spreadsheet (CSV)")), el("details", {}, el("summary", {}, "Scan again"), sendRow()), more)));
  refresh();
}
function save_file(name, data, type) { const a = el("a", { href: URL.createObjectURL(new Blob([data], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

// ---------- styles ----------
async function styles() {
  const s = (await all("styles")).sort((a, b) => b.created - a.created);
  page(el("div.head", {}, el("h1", {}, "Saved styles"), el("a.btn", { href: "#new" }, "New client")), s.length ? el("ul.styles", {}, s.map((x) => el("li", {}, x.photo ? el("img", { src: x.photo, alt: "" }) : figure("front", measuresFor(x.features)), el("b", {}, x.style), el("button.btn.second", { type: "button", onclick: () => create(x.id) }, "Use this style"), danger("Delete style", "Tap again to delete", async () => { await remove("styles", x.id); styles(); })))) : el("p", {}, "No saved styles yet. When you create a client, tick “Save this style to use again” and it will appear here."));
}

// ---------- what the tape says about the scan ----------
async function accuracy() {
  const u = unit(), d = {}; for (const j of await all("jobs")) if (j.scan) for (const k in j.tape) if (j.scan.values[k] != null) (d[k] ??= []).push(j.tape[k] - j.scan.values[k]);
  const rows = ORDER.filter((k) => d[k]).map((k) => { const n = d[k].length, bias = d[k].reduce((a, b) => a + b, 0) / n, off = d[k].reduce((a, b) => a + Math.abs(b), 0) / n; return el("tr", {}, el("th", { scope: "row" }, MEASURES[k][0]), el("td", {}, n), el("td", {}, show(off, u) || "0"), el("td", {}, n < 5 ? "Need 5 or more" : Math.abs(bias) < 0.6 ? "Even" : `Scans ${show(Math.abs(bias), u)} ${bias > 0 ? "under" : "over"}`)); });
  page(el("div.head", {}, el("h1", {}, "Tape check"), unitPick(accuracy)), el("div.wide", {}, el("p", {}, "Every tape value you enter on a sheet is compared with the scan. This is how you learn which scanned sizes to trust for your clients."),
    rows.length ? el("table.plain", {}, el("thead", {}, el("tr", {}, ["Measurement", "Times taped", `Average gap (${u})`, "Pattern"].map((t) => el("th", { scope: "col" }, t)))), el("tbody", {}, rows)) : el("p.risk", {}, "Nothing to compare yet. Scan yourself or a friend, then enter the tape measurements on their sheet."),
    el("details", {}, el("summary", {}, "How precise the scan was in testing"), el("p", {}, "These are average gaps on computer-generated bodies in ideal conditions. Real people, clothes and rooms will be less precise."), el("table.plain", {}, el("tbody", {}, ORDER.map((k) => el("tr", {}, el("th", { scope: "row" }, MEASURES[k][0]), el("td", {}, `${show(SIM_ERROR[k], "cm")} cm`), el("td", {}, `${(SIM_ERROR[k] / inch).toFixed(1)} in`))))))));
}

// ---------- settings ----------
async function settings() {
  const err = el("p.err", { role: "alert" }), file = el("input", { id: "restore", type: "file", accept: "application/json,.json", onchange: async () => {
    try { const o = JSON.parse(await file.files[0].text()); if (o.app !== "cutsheet" || !Array.isArray(o.jobs) || !Array.isArray(o.styles)) throw 0;
      const pic = (x) => { x.photo = typeof x.photo === "string" && x.photo.startsWith("data:image/") ? x.photo : ""; return x; };
      for (const x of o.jobs) if (typeof x.id === "string" && x.features && Array.isArray(x.measures) && STATUS[x.status]) await put("jobs", pic({ ...x, measures: ORDER.filter((k) => x.measures.includes(k)), tape: x.tape || {}, ease: x.ease || {} }));
      for (const x of o.styles) if (typeof x.id === "string" && x.features) await put("styles", pic(x)); toast("Backup restored."); err.textContent = "";
    } catch { err.textContent = "That file isn't a Cutsheet backup."; } } });
  page(el("div.narrow", {}, el("h1", {}, "Settings"), el("h2", {}, "Units"), unitPick(settings), el("h2", {}, "Backup"), el("p", {}, "Clients and styles are stored only in this browser. Clearing its data deletes them, and Safari can clear a site you have not opened for a week. Save a backup regularly."),
    el("button.btn", { type: "button", onclick: async () => { save_file(`cutsheet-backup-${new Date().toLocaleDateString("en-CA")}.json`, JSON.stringify({ app: "cutsheet", version: 1, jobs: await all("jobs"), styles: await all("styles") }), "application/json"); toast("Backup saved. It holds client details, so keep it private."); } }, "Save a backup"), field("Restore a backup", file, "Clients in the backup replace the same clients here."), err));
}

async function route() {
  const h = location.hash; scrollTo(0, 0);
  try {
    document.querySelectorAll(".bar nav a").forEach((a) => a.toggleAttribute("aria-current", a.hash === h || (a.hash === "#clients" && /^(#clients|#new|#job-|#r\.|$)/.test(h))));
    if (h.startsWith("#r.")) { const r = readResult(h); if (r) return await receive(r); page(el("section.narrow", {}, el("h1", {}, "This results link is incomplete"), el("p", {}, "Ask your client to send it again, or paste their whole message."), el("button.btn", { type: "button", onclick: paste }, "Paste the message"))); return; }
    if (h.startsWith("#job-")) return await sheet(h.slice(5));
    await ({ "#new": () => create(), "#styles": styles, "#accuracy": accuracy, "#settings": settings }[h] || clients)();
  } catch (e) { console.error(e); page(el("section.narrow", {}, el("h1", {}, "Your clients could not be loaded"), el("p", {}, "This browser is blocking storage. Turn off private browsing, then reload."))); }
}
addEventListener("hashchange", route); route();
