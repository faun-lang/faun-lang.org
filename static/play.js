// The playground's page: the editor, the links that carry a program, and the
// output of play-worker.js, which builds and runs it.

const form = document.querySelector("#play");
const { source, args, input, finish, stop, share } = form.elements;
const highlighted = form.querySelector(".editor code");
const output = form.querySelector(".output pre");
const prompt = form.querySelector("#prompt");
const examples = document.querySelectorAll(".examples [href^='#']");
const [progress, status] = form.querySelectorAll("progress, [role=status]");

// What fields a link sets, and the longest program it may carry.
const FIELDS = { source, args, input };
const LONGEST = 1 << 18;
const LONGEST_INPUT_SHOWN = 6;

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

function draw() {
  // A last line that is empty has no height of its own.
  highlighted.replaceChildren(...highlight(source.value), "\n");
  input.rows = Math.min(input.value.split("\n").length, LONGEST_INPUT_SHOWN);
}
form.addEventListener("input", draw);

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
  draw();
  for (const link of examples) link.ariaCurrent = link.hash === location.hash ? "true" : null;
}
addEventListener("hashchange", open);

// Going back from an example leads to what was in the editor.
for (const link of examples) {
  link.addEventListener("click", async (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    end("");
    if (!isChanged()) return;
    event.preventDefault();
    await keep();
    location.hash = link.hash;
  });
}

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
// Whether the program has asked for input, which it was not given before, and
// whether it waits for it now.
let isAsking = false;
let isWaiting = false;

function end(text) {
  worker?.terminate();
  output.append(...prompt.childNodes);
  worker = undefined;
  if ([stop, finish].includes(document.activeElement) || (isAsking && document.activeElement === input)) output.focus();
  if (isAsking) converse(false);
  progress.hidden = stop.hidden = true;
  status.textContent = text;
}

/** Moves the input to the end of the output or back, empty both times. */
function converse(asking) {
  isAsking = asking;
  isWaiting = false;
  form.classList.toggle("asking", asking);
  finish.hidden = !asking;
  input.enterKeyHint = asking ? "send" : "";
  input.value = form.style.paddingBottom = "";
  draw();
}

function waitForInput() {
  if (!isAsking) {
    converse(true);
    // Someone who has gone back to the editor stays there.
    if (document.activeElement !== source || !isChanged()) input.focus({ preventScroll: true });
  }
  isWaiting = true;
  // The input follows a prompt on its line.
  const last = output.lastChild;
  if (last instanceof Text) prompt.append(last.splitText(last.data.lastIndexOf("\n") + 1));
  status.textContent = "Waiting for input";
  showInput();
}

/** Scrolls to the input, above the keyboard of a phone, which covers the page
    without making it shorter. */
function showInput() {
  if (!isAsking) return;
  form.style.paddingBottom = `${innerHeight - visualViewport.height}px`;
  finish.parentElement.scrollIntoView({ block: "nearest" });
  const hidden = finish.parentElement.getBoundingClientRect().bottom - visualViewport.offsetTop - visualViewport.height;
  if (hidden > 0) scrollBy(0, hidden);
}
visualViewport.addEventListener("resize", showInput);

/** Gives the program what is typed, as a line or as the last of its input. */
function send(isLast) {
  if (!isWaiting) return;
  const text = input.value + (isLast ? "" : "\n");
  output.append(...prompt.childNodes, span("bold", input.value), text && "\n");
  input.value = "";
  draw();
  isWaiting = false;
  status.textContent = "Running";
  worker.postMessage({ text, isLast });
}
finish.addEventListener("click", () => send(true));
input.addEventListener("keydown", (event) => {
  if (!isAsking || event.isComposing) return;
  const isLine = event.key === "Enter" && !(event.shiftKey || event.ctrlKey || event.metaKey);
  const isLast = event.key === "d" && event.ctrlKey;
  if (!isLine && !isLast) return;
  event.preventDefault();
  send(isLast);
});

function run(command) {
  end(compiler ? "Compiling" : "Loading the compiler");
  if (isChanged()) keep();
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
    if (data.output) print(data.output);
    if (data.asks) waitForInput();
    if (!("status" in data)) return;
    const hasAsked = isAsking;
    end(data.status > 0 ? `Exit status ${data.status}` : "");
    if (!hasAsked) return;
    const last = span("", "");
    output.append(last);
    last.scrollIntoView({ block: "nearest" });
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
