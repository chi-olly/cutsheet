import { el } from "./dom.js";

// The front page: shown at the bare address. Everything else in the app has a hash.
export function home(known) {
  const start = () => el("a.go", { href: known ? "#clients" : "#new" }, known ? "Open your clients" : "Create a scan link");
  const row = (name, size, tape) => el("li", tape ? { className: "check" } : {}, el("span", {}, name), tape ? el("b", {}, "Tape this") : null, el("strong", {}, size));
  return [
    el("section.stage", {},
      el("div.word", { "aria-hidden": "true" }, el("span", {}, "Cut"), el("img", { src: "img/form.webp", alt: "", width: 415, height: 1403, fetchPriority: "high" }), el("span", {}, "sheet")),
      el("div.pitch", {}, el("h1", {}, "Get a client's measurements from their phone."), el("p", {}, "You send a link. They scan themselves with their phone. You get the sizes for the style you're making."), start())),
    el("section.cutting", {},
      el("div.cutline", { "aria-hidden": "true" }, el("span", {}, el("img", { src: "img/shears.webp", alt: "" }))),
      el("ol", {},
        el("li", {}, el("h2", {}, "Name the style"), el("p", {}, "Senator, corset gown, anything. Add a picture if you have one.")),
        el("li", {}, el("h2", {}, "Send the link"), el("p", {}, "A voice guides your client through four photos. The photos never leave their phone.")),
        el("li", {}, el("h2", {}, "Check, then cut"), el("p", {}, "Tape the sizes marked in yellow. The rest are ready to use, but check them against your pattern.")))),
    el("section.honest", {},
      el("div", {}, el("h2", {}, "It tells you what not to trust."), el("p", {}, "A camera can't replace your tape for every size. Chest is always marked, and close fits get more marks than loose ones."), el("p", {}, "So far it has been tested only on computer-generated bodies. Check it against your own tape before you rely on it.")),
      el("figure", {}, el("ul", {}, row("Chest", "43¾", true), row("Waist", "37½"), row("Hip", "42½"), row("Shoulder to knee", "38½", true), row("Inside leg", "32")), el("figcaption", {}, "Example sheet, in inches")), start()),
  ];
}
