// Builds a program and runs it, away from the page, which stops it by ending
// this worker. The page passes the compiler back once it is loaded.

const LONGEST_OUTPUT = 1 << 18;
// What a program writes is sent at once up to this many bytes, and then every
// this many milliseconds, since each message costs the page time.
const SENT_AT_ONCE = 1 << 12;
const LONGEST_WAIT = 50;
// WASI's names for the errors a program can meet here.
const BAD_DESCRIPTOR = 8;
const NOT_FOUND = 44;
// The status of a Faun program that asks for more memory than there is, and
// what to say when that is the likely reason for it.
const OUT_OF_MEMORY = 2;
const NO_MEMORY = "out of memory: a program here has 256 MiB";
// A program waits for a line where the browser can suspend WebAssembly.
const CAN_ASK = "Suspending" in WebAssembly;
const CANNOT_ASK = "this browser cannot ask for input as a program runs: write it above, and run again";

const encoder = new TextEncoder();

class Exit {
  constructor(status) {
    this.status = status;
  }
}

/** Sends the page what is written, in pieces, up to a limit. */
class Output {
  decoders = [, new TextDecoder(), new TextDecoder()];
  size = 0;
  pending = "";
  sent = performance.now();

  write(stream, bytes) {
    this.size += bytes.length;
    this.pending += this.decoders[stream].decode(bytes, { stream: true });
    if (this.size > LONGEST_OUTPUT) throw new Error(`stopped after ${LONGEST_OUTPUT >> 10} KiB of output`);
    if (this.size < SENT_AT_ONCE || performance.now() - this.sent > LONGEST_WAIT) this.send();
  }

  /** Adds the last words on why something stopped, whatever has come before. */
  note(text) {
    this.pending += `${text}\n`;
  }

  send() {
    if (this.pending) postMessage({ output: this.pending });
    this.pending = "";
    this.sent = performance.now();
  }
}

let answer;

/** Has the page ask for a line, or for the end of the input. */
function ask(output) {
  output.send();
  postMessage({ asks: true });
  return new Promise((resolve) => (answer = resolve));
}

/** Runs a program and returns its exit status, or -1 if it was stopped. Returns
    a promise of it if the program asks for the input that it is not given. */
function execute(module, { args, input, asks }, output, write) {
  let memory;
  const view = () => new DataView(memory.buffer);
  const bytes = (at, length) => new Uint8Array(memory.buffer, at, length);
  const words = (at, ...values) => values.forEach((value, i) => view().setUint32(at + 4 * i, value, true));
  const strings = ["main", ...args.split(/\s+/).filter(Boolean)].map((arg) => encoder.encode(`${arg}\0`));
  let unread = encoder.encode(input);
  let hasEnded = !asks;
  // Calls `move` with each piece of memory a read or a write names, until one
  // moves less than it could.
  const transfer = (vectors, count, moved, move) => {
    let total = 0;
    for (let i = 0; i < count; i++) {
      const at = vectors + 8 * i;
      const piece = bytes(view().getUint32(at, true), view().getUint32(at + 4, true));
      const size = move(piece);
      total += size;
      if (size < piece.length) break;
    }
    words(moved, total);
    return 0;
  };
  const read = (_stream, vectors, count, moved) => {
    if (!unread.length && !hasEnded) throw new Error(CANNOT_ASK);
    return transfer(vectors, count, moved, (piece) => {
      const filled = unread.subarray(0, piece.length);
      piece.set(filled);
      unread = unread.subarray(filled.length);
      return filled.length;
    });
  };
  const askAndRead = async (...where) => {
    while (!unread.length && !hasEnded) {
      const { text, isLast } = await ask(output);
      unread = encoder.encode(text);
      hasEnded = isLast;
    }
    return read(...where);
  };
  const now = (clock) => BigInt(Math.round((clock === 0 ? Date.now() : performance.now()) * 1e6));
  const system = {
    fd_write: (stream, vectors, count, moved) =>
      transfer(vectors, count, moved, (piece) => (write(stream, piece.slice()), piece.length)),
    fd_read: asks && CAN_ASK ? new WebAssembly.Suspending(askAndRead) : read,
    fd_filestat_get: (stream, at) => {
      bytes(at, 64).fill(0);
      words(at + 32, unread.length);
      return 0;
    },
    fd_pread: () => BAD_DESCRIPTOR,
    fd_pwrite: () => BAD_DESCRIPTOR,
    fd_close: () => BAD_DESCRIPTOR,
    path_open: () => NOT_FOUND,
    random_get: (at, length) => {
      for (let done = 0; done < length; done += 65536) {
        crypto.getRandomValues(bytes(at + done, Math.min(length - done, 65536)));
      }
      return 0;
    },
    clock_time_get: (clock, _precision, at) => {
      view().setBigUint64(at, now(clock), true);
      return 0;
    },
    // Only `sleep!` calls this, with one clock and the moment to wait for. A
    // worker has no other way to wait without returning.
    poll_oneoff: (subscription, _events, _count, happened) => {
      output.send();
      const clock = view().getUint32(subscription + 16, true);
      const until = view().getBigUint64(subscription + 24, true);
      while (now(clock) < until);
      words(happened, 1);
      return 0;
    },
    args_sizes_get: (count, size) => {
      words(count, strings.length);
      words(
        size,
        strings.reduce((total, string) => total + string.length, 0),
      );
      return 0;
    },
    args_get: (addresses, at) => {
      strings.forEach((string, i) => {
        words(addresses + 4 * i, at);
        bytes(at, string.length).set(string);
        at += string.length;
      });
      return 0;
    },
    proc_exit: (status) => {
      throw new Exit(status);
    },
  };
  const ended = (stop) => {
    if (stop instanceof Exit) {
      if (stop.status === OUT_OF_MEMORY && memory?.buffer.byteLength > 1 << 26) output.note(NO_MEMORY);
      return stop.status;
    }
    output.note(reason(stop));
    return -1;
  };
  try {
    const { exports } = new WebAssembly.Instance(module, { wasi_snapshot_preview1: system });
    memory = exports.memory;
    if (asks && CAN_ASK) return WebAssembly.promising(exports._start)().then(() => 0, ended);
    exports._start();
    return 0;
  } catch (stop) {
    return ended(stop);
  }
}

/** Why the engine stopped a program or the compiler. Each has its own words. */
function reason(error) {
  const isStack = /call stack|recursion/.test(error.message);
  return isStack ? "out of stack: the browser allows no deeper recursion" : error.message;
}

/** Calls `run` or `test` of the compiler. Returns the program that `run` built,
    if it could. */
function build(compiler, command, source, output) {
  let program;
  const { exports } = new WebAssembly.Instance(compiler, {
    page: {
      report: (at, length) => output.write(2, new Uint8Array(exports.memory.buffer, at, length).slice()),
      execute: (at, length) => {
        const module = new WebAssembly.Module(new Uint8Array(exports.memory.buffer, at, length));
        postMessage({ running: true });
        if (command === "run") {
          program = module;
          return 0;
        }
        // The expectations' records are the compiler's to read.
        const records = [];
        const ended = execute(module, { args: "", input: "" }, output, (stream, bytes) =>
          stream === 1 ? bytes.forEach((byte) => records.push(byte)) : output.write(stream, bytes),
        );
        new Uint8Array(exports.memory.buffer).set(records, exports.buffer(records.length));
        return ended;
      },
    },
  });
  const bytes = encoder.encode(source);
  const at = exports.buffer(bytes.length);
  new Uint8Array(exports.memory.buffer).set(bytes, at);
  exports[command]();
  return program;
}

/** Fetches the compiler, which is compressed whatever the server does, and
    says how much of it has come. */
async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`cannot load the compiler: status ${response.status}`);
  const size = Number(response.headers.get("content-length"));
  let come = 0;
  const count = new TransformStream({
    transform(piece, stream) {
      come += piece.length;
      if (size) postMessage({ loaded: come / size });
      stream.enqueue(piece);
    },
  });
  const module = response.body.pipeThrough(count).pipeThrough(new DecompressionStream("gzip"));
  return WebAssembly.compileStreaming(new Response(module, { headers: { "content-type": "application/wasm" } }));
}

async function start({ command, compiler, url, source, args, input }) {
  const output = new Output();
  let status = 0;
  try {
    if (!compiler) {
      compiler = await load(url);
      postMessage({ compiler });
    }
    const program = build(compiler, command, source, output);
    const write = (stream, bytes) => output.write(stream, bytes);
    if (program) status = await execute(program, { args, input, asks: !input }, output, write);
  } catch (error) {
    output.note(reason(error));
    status = -1;
  }
  output.send();
  postMessage({ status });
}

onmessage = ({ data }) => ("command" in data ? start(data) : answer(data));
