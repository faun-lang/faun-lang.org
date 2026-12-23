// The history's popup: the nearest dot's figure, compiler and day, under the
// pointer or as the arrows move along a line, which is one stop for the
// keyboard. A tap shows a dot, and another tap on it opens its commit. Without
// this, each dot is a link with the same in its title.
const tip = Object.assign(document.createElement("div"), { id: "tip", hidden: true });
tip.setAttribute("role", "status");
document.body.append(tip);
let shown = null;

function hide() {
  shown?.classList.remove("on");
  shown = null;
  tip.hidden = true;
}
function show(dot) {
  if (dot === shown) return;
  hide();
  shown = dot;
  dot.classList.add("on");
  const [value, ...about] = dot.ariaLabel.split(" · ");
  tip.replaceChildren(Object.assign(document.createElement("b"), { textContent: value }), about.join(" · "));
  tip.hidden = false;
  const at = dot.getBoundingClientRect(), left = at.left + at.width / 2 - tip.offsetWidth / 2, above = at.top - tip.offsetHeight - 10;
  tip.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - tip.offsetWidth - 8, left))}px`;
  tip.style.top = `${above < 8 ? at.bottom + 10 : above}px`;
}
function nearest(line, x) {
  const away = (dot) => Math.abs(dot.getBoundingClientRect().left + dot.offsetWidth / 2 - x);
  return [...line.querySelectorAll("a")].reduce((best, dot) => (away(dot) < away(best) ? dot : best));
}

for (const line of document.querySelectorAll(".line")) {
  const dots = [...line.querySelectorAll("a")];
  for (const dot of dots) {
    // The browser's own popup would come over this one.
    dot.ariaLabel = dot.title;
    dot.removeAttribute("title");
    dot.tabIndex = dot === dots.at(-1) ? 0 : -1;
  }
}
document.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  const line = event.target.closest(".line");
  if (line) show(nearest(line, event.clientX));
  else hide();
});
let pressed = {};
document.addEventListener("pointerdown", (event) => (pressed = { touch: event.pointerType !== "mouse", shown }), true);
document.addEventListener("click", (event) => {
  const line = event.target.closest(".line");
  if (!line) return hide();
  if (!pressed.touch) return;
  const dot = nearest(line, event.clientX);
  if (dot === pressed.shown) return;
  event.preventDefault();
  show(dot);
});
document.addEventListener("focusin", (event) => event.target.matches(".line a:focus-visible") && show(event.target));
document.addEventListener("focusout", (event) => event.target.matches(".line a") && hide());
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") return hide();
  const step = { ArrowLeft: "previousElementSibling", ArrowRight: "nextElementSibling" }[event.key];
  if (!step || !event.target.matches(".line a")) return;
  event.preventDefault();
  const next = event.target[step];
  if (!next?.matches("a")) return;
  event.target.tabIndex = -1;
  next.tabIndex = 0;
  next.focus();
});
addEventListener("scroll", hide, { passive: true });
