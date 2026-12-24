// The contents beside a long page: marks the section being read, and closes
// the panel they open in on a phone once a link is followed.

const contents = document.querySelector("#contents");
const links = new Map([...contents.querySelectorAll("li a")].map((link) => [link.hash.slice(1), link]));
const headings = [...links.keys()].map((id) => document.getElementById(id));

function mark() {
  const line = innerHeight / 4;
  const read = headings.findLast((heading) => heading.getBoundingClientRect().top < line);
  const link = links.get(read?.id);
  const marked = contents.querySelector("li [aria-current]");
  if (link === marked) return;
  marked?.removeAttribute("aria-current");
  link?.setAttribute("aria-current", "true");
  link?.scrollIntoView({ block: "nearest" });
}
addEventListener("scroll", mark, { passive: true });
mark();

contents.addEventListener("click", (event) => {
  if (event.target.closest("a") && contents.matches(":popover-open")) contents.hidePopover();
});
