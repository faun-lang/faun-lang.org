// The playground's page: the editor, the links that carry a program, and the
// output of play-worker.js, which builds and runs it.

const form = document.querySelector("#play");
const { source, args, input, examples, stop, share } = form.elements;
const highlighted = form.querySelector(".editor code");
const output = form.querySelector(".output pre");
const [progress, status] = form.querySelectorAll("progress, [role=status]");

// What fields a link sets, and the longest program it may carry.
const FIELDS = { source, args, input };
const LONGEST = 1 << 18;

// A string's `${}` contains no other string, comment or brace.
const TOKENS = new RegExp(
  Object.entries({
    comment: /#.*/,
    string: /"(?:[^"\\$]|\\[^]|\$+(?:[^"\\${]|\\[^]|\{[^"{}]*\}))*\$*"?|'(?:\\u\{\w*\}|\\?[^\n])'/,
    keyword: /\b(?:package|import|export|if|then|else|is|return|where|expect)\b/,
    constant: /\b(?:\d\w*(?:\.\d\w*)?|True|False)\b/,
    type: /\b[A-Z]\w*/,
    function: /\b[a-z_]\w*!|\b[a-z_]\w*(?=\(|(?:, \w+)* :)/,
    property: /(?<=[^.]\.)[a-z_]\w*/,
    name: /\w+/,
    operator: /[^\w\s"'#]+/,
  })
    .map(([name, { source }]) => `(?<${name}>${source})`)
    .join("|"),
  "gm",
);

/** The code in pieces, each a text or an element of its class. */
function highlight(code) {
  const pieces = [];
  let at = 0;
  for (const { 0: text, index, groups } of code.matchAll(TOKENS)) {
    pieces.push(code.slice(at, index));
    const name = Object.keys(groups).find((name) => groups[name]);
    const parts = name === "string" ? text.split(/(\$\{[^"{}]*\})/) : [text];
    parts.forEach((part, i) => pieces.push(...(i % 2 ? highlight(part) : [span(name, part)])));
    at = index + text.length;
  }
  pieces.push(code.slice(at));
  return pieces;
}

function span(name, text) {
  const element = document.createElement("span");
  element.className = name;
  element.textContent = text;
  return element;
}

// A last line that is empty has no height of its own.
const draw = () => highlighted.replaceChildren(...highlight(source.value), "\n");
source.addEventListener("input", draw);

// A new line starts below the text of the last. Tab leaves the editor, as anywhere
// on a page.
source.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  const line = source.value.slice(0, source.selectionStart).split("\n").at(-1);
  document.execCommand("insertText", false, `\n${line.match(/^ */)[0]}`);
});

// A link is the fields as JSON, compressed, in the address's fragment.
async function encode(fields) {
  const compressed = new Blob([JSON.stringify(fields)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
  const text = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Anyone may have written the link, so all it can do is fill the fields. */
async function decode(link) {
  const bytes = Uint8Array.from(atob(link.replaceAll("-", "+").replaceAll("_", "/")), (byte) => byte.charCodeAt(0));
  const pieces = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (let piece; !(piece = await pieces.read()).done; ) {
    text += decoder.decode(piece.value, { stream: true });
    if (text.length > LONGEST) throw new Error("too long");
  }
  const fields = JSON.parse(text);
  return Object.fromEntries(Object.keys(FIELDS).map((name) => [name, String(fields[name] ?? "")]));
}

const written = () => Object.fromEntries(Object.entries(FIELDS).map(([name, field]) => [name, field.value]));
let opened = JSON.stringify(written());

const isChanged = () => JSON.stringify(written()) !== opened;

/** Puts the fields in the address, so that leaving the page keeps them. */
async function keep() {
  opened = JSON.stringify(written());
  history.replaceState(null, "", `#${await encode(written())}`);
}

async function open() {
  if (location.hash.length < 2) return;
  end("");
  try {
    const fields = await decode(location.hash.slice(1));
    for (const [name, field] of Object.entries(FIELDS)) field.value = fields[name];
  } catch {
    status.textContent = "This link is broken.";
    return;
  }
  opened = JSON.stringify(written());
  output.replaceChildren();
  form.querySelector("details").open = Boolean(args.value || input.value);
  draw();
}
addEventListener("hashchange", open);

examples.addEventListener("change", async () => {
  const link = examples.value;
  examples.selectedIndex = 0;
  // Going back then leads to what was in the editor.
  if (isChanged()) await keep();
  location.hash = link;
});

share.addEventListener("click", async () => {
  await keep();
  const copied = await navigator.clipboard?.writeText(location.href).then(
    () => true,
    () => false,
  );
  status.textContent = copied ? "Link copied" : "The link is this page's address.";
});

let worker;
let compiler;

function end(text) {
  worker?.terminate();
  worker = undefined;
  if (document.activeElement === stop) form.querySelector("[value=run]").focus();
  progress.hidden = stop.hidden = true;
  status.textContent = text;
}

function run(command) {
  if (isChanged()) keep();
  end(compiler ? "Compiling" : "Loading the compiler");
  output.replaceChildren();
  stop.hidden = false;
  progress.hidden = Boolean(compiler);
  progress.removeAttribute("value");
  output.parentElement.scrollIntoView({ block: "nearest" });
  worker = new Worker(form.dataset.worker);
  worker.onerror = () => end("The compiler could not start.");
  worker.onmessage = ({ data }) => {
    if ("loaded" in data) progress.value = data.loaded;
    if (data.compiler) {
      ({ compiler } = data);
      progress.hidden = true;
      status.textContent = "Compiling";
    }
    if (data.running) status.textContent = "Running";
    if (data.reads) form.querySelector("details").open = true;
    if (data.output) print(data.output);
    if ("status" in data) end(data.status > 0 ? `Exit status ${data.status}` : "");
  };
  worker.postMessage({ command, compiler, url: form.dataset.compiler, ...written() });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  run(event.submitter?.value ?? "run");
});
form.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  run("run");
});
stop.addEventListener("click", () => end("Stopped"));

// The colours of a terminal, by the last digit of each one's number.
const COLOURS = ["comment", "constant", "string", "type", "function", "keyword", "property"];

function print(text) {
  const [first, ...styled] = text.split("\x1b[");
  output.append(first);
  for (const piece of styled) {
    const [, style, rest] = piece.match(/^([\d;]*)m([^]*)/) ?? [, "", piece];
    const [colour] = style.match(/[39][0-6]$/) ?? [];
    const name = [colour && COLOURS[colour[1]], /^1\b/.test(style) && "bold"].filter(Boolean).join(" ");
    output.append(name ? span(name, rest) : rest);
  }
}

// Safari on a phone enlarges the page to type in a field with small text,
// unless the page has a largest scale. It lets the reader enlarge it still.
if (CSS.supports("-webkit-touch-callout", "none")) {
  document.querySelector("meta[name=viewport]").content += ", maximum-scale=1";
}

draw();
open();
