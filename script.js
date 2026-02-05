const output = document.getElementById("output");
const form = document.getElementById("commandForm");
const input = document.getElementById("commandInput");
const promptLabel = document.querySelector(".prompt-label");

const bootLines = [
  "[ OK ] Booting HackerOS 1.0.0...",
  "[ OK ] Mounting virtual filesystems...",
  "[ OK ] Starting encrypted shell daemon...",
  "Welcome, operator. Type 'help' to begin.",
];

const FILE = "file";
const DIR = "dir";

function dir(children = {}) {
  return { type: DIR, children };
}

function file(content = "") {
  return { type: FILE, content };
}

const fsRoot = dir({
  root: dir({
    "readme.txt": file("Welcome to the interactive browser terminal.\\nTry: help, ls, cd, cat, nano, echo, mkdir, touch, rm, tree"),
    projects: dir({
      "portfolio.txt": file("Build: terminal portfolio\\nStatus: online"),
    }),
    logs: dir({
      "system.log": file("[INFO] All systems operational."),
    }),
    secrets: dir({
      "shadow.db": file("ACCESS DENIED: encrypted blob"),
    }),
  }),
  home: dir({
    guest: dir({
      "notes.txt": file("Nothing to see here... yet."),
    }),
  }),
  etc: dir({
    "hosts": file("127.0.0.1 localhost"),
  }),
  var: dir({
    tmp: dir({}),
  }),
});

const shell = {
  user: "root",
  host: "hacker",
  cwd: ["root"],
  history: [],
  historyIndex: 0,
};

const commandRegistry = {
  help: {
    description: "show all commands",
    run: () => {
      const names = Object.keys(commandRegistry).sort();
      return ["Commands:", ...names.map((name) => `${name.padEnd(10)} ${commandRegistry[name].description}`)];
    },
  },
  pwd: {
    description: "print current directory",
    run: () => [`/${shell.cwd.join("/")}`],
  },
  ls: {
    description: "list files/folders",
    run: (args) => {
      const target = resolvePath(args[0] || ".");
      if (target.error) return [target.error];
      if (target.node.type === FILE) return [target.path];
      const entries = Object.keys(target.node.children);
      if (!entries.length) return ["(empty)"];
      return [entries.join("  ")];
    },
  },
  cd: {
    description: "change directory",
    run: (args) => {
      const next = args[0] || "/root";
      const target = resolvePath(next);
      if (target.error) return [target.error];
      if (target.node.type !== DIR) return [`cd: not a directory: ${next}`];
      shell.cwd = target.parts;
      updatePrompt();
      return [];
    },
  },
  cat: {
    description: "print file content",
    run: (args) => {
      if (!args[0]) return ["cat: missing file operand"];
      const target = resolvePath(args[0]);
      if (target.error) return [target.error];
      if (target.node.type !== FILE) return [`cat: ${args[0]}: is a directory`];
      return target.node.content.split("\n");
    },
  },
  echo: {
    description: "print text or write with >",
    run: (args) => {
      const redirectIndex = args.indexOf(">");
      if (redirectIndex >= 0) {
        const text = args.slice(0, redirectIndex).join(" ");
        const destination = args[redirectIndex + 1];
        if (!destination) return ["echo: missing redirect target"];
        const writeRes = writeFile(destination, text);
        return writeRes.error ? [writeRes.error] : [];
      }
      return [args.join(" ")];
    },
  },
  touch: {
    description: "create empty file",
    run: (args) => {
      if (!args[0]) return ["touch: missing file operand"];
      const res = writeFile(args[0], "", true);
      return res.error ? [res.error] : [];
    },
  },
  mkdir: {
    description: "create directory",
    run: (args) => {
      if (!args[0]) return ["mkdir: missing operand"];
      const res = makeDir(args[0]);
      return res.error ? [res.error] : [];
    },
  },
  rm: {
    description: "remove file/folder",
    run: (args) => {
      if (!args[0]) return ["rm: missing operand"];
      const res = removePath(args[0]);
      return res.error ? [res.error] : [];
    },
  },
  nano: {
    description: "quick-edit a file: nano <file> <text>",
    run: (args) => {
      if (args.length < 2) return ["nano: usage: nano <file> <new text>"];
      const [target, ...textParts] = args;
      const res = writeFile(target, textParts.join(" "));
      return res.error ? [res.error] : [`saved ${target}`];
    },
  },
  tree: {
    description: "show directory tree",
    run: (args) => {
      const target = resolvePath(args[0] || ".");
      if (target.error) return [target.error];
      const lines = [];
      const rootName = args[0] || ".";
      lines.push(rootName);
      renderTree(target.node, "", lines);
      return lines;
    },
  },
  whoami: {
    description: "print active user",
    run: () => [shell.user],
  },
  uname: {
    description: "show system information",
    run: () => ["Linux hackerbox 6.6.6-hyper #1 SMP x86_64 GNU/Linux"],
  },
  date: {
    description: "show current date",
    run: () => [new Date().toString()],
  },
  clear: {
    description: "clear terminal output",
    run: () => {
      output.innerHTML = "";
      return [];
    },
  },
  reset: {
    description: "reset terminal session",
    run: () => {
      output.innerHTML = "";
      bootLines.forEach((line) => printLine(line));
      return ["Session reset complete."];
    },
  },
};

function renderTree(node, prefix, lines) {
  if (node.type === FILE) return;
  const names = Object.keys(node.children);
  names.forEach((name, index) => {
    const child = node.children[name];
    const isLast = index === names.length - 1;
    const branch = isLast ? "└── " : "├── ";
    lines.push(`${prefix}${branch}${name}${child.type === DIR ? "/" : ""}`);
    if (child.type === DIR) {
      renderTree(child, `${prefix}${isLast ? "    " : "│   "}`, lines);
    }
  });
}

function tokenize(inputLine) {
  return inputLine.match(/(?:"[^"]*"|'[^']*'|\S+)/g)?.map((token) => token.replace(/^['"]|['"]$/g, "")) || [];
}

function normalizeParts(path) {
  const parts = path.startsWith("/") ? [] : [...shell.cwd];
  const segments = path.split("/").filter(Boolean);

  for (const segment of segments) {
    if (segment === ".") continue;
    if (segment === "..") {
      if (parts.length > 0) parts.pop();
    } else {
      parts.push(segment);
    }
  }

  return parts;
}

function resolvePath(path) {
  const normalized = normalizeParts(path);
  let node = fsRoot;

  for (const part of normalized) {
    if (node.type !== DIR || !node.children[part]) {
      return { error: `path not found: ${path}` };
    }
    node = node.children[part];
  }

  return {
    node,
    parts: normalized,
    path: `/${normalized.join("/")}` || "/",
  };
}

function resolveParent(path) {
  const segments = path.split("/").filter(Boolean);
  const name = segments.pop();
  const parentPath = path.startsWith("/") ? `/${segments.join("/")}` : segments.join("/") || ".";
  const parent = resolvePath(parentPath);
  if (parent.error) return { error: parent.error };
  if (parent.node.type !== DIR) return { error: `not a directory: ${parentPath}` };
  return { parent: parent.node, name };
}

function writeFile(path, content, createOnly = false) {
  const target = resolvePath(path);

  if (!target.error) {
    if (target.node.type !== FILE) return { error: `cannot write: ${path} is a directory` };
    if (!createOnly) target.node.content = content;
    return { ok: true };
  }

  const info = resolveParent(path);
  if (info.error) return { error: info.error };
  if (!info.name) return { error: "invalid path" };

  info.parent.children[info.name] = file(content);
  return { ok: true };
}

function makeDir(path) {
  const target = resolvePath(path);
  if (!target.error) return { error: `mkdir: cannot create directory '${path}': file exists` };
  const info = resolveParent(path);
  if (info.error) return { error: info.error };
  if (!info.name) return { error: "mkdir: invalid directory name" };
  info.parent.children[info.name] = dir({});
  return { ok: true };
}

function removePath(path) {
  const info = resolveParent(path);
  if (info.error) return { error: info.error };
  if (!info.name || !info.parent.children[info.name]) return { error: `rm: cannot remove '${path}': No such file or directory` };
  delete info.parent.children[info.name];
  return { ok: true };
}

function updatePrompt() {
  promptLabel.textContent = `${shell.user}@${shell.host}:/${shell.cwd.join("/")}#`;
}

function printLine(text, className = "") {
  const line = document.createElement("p");
  line.className = `line ${className}`.trim();
  line.textContent = text;
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}

function runCommand(rawValue) {
  const value = rawValue.trim();
  if (!value) return;

  shell.history.push(value);
  shell.historyIndex = shell.history.length;

  printLine(`${promptLabel.textContent} ${value}`);

  const tokens = tokenize(value);
  const commandName = tokens[0];
  const args = tokens.slice(1);
  const command = commandRegistry[commandName];

  if (!command) {
    printLine(`command not found: ${commandName}`, "error");
    return;
  }

  const lines = command.run(args) || [];
  lines.forEach((line) => printLine(line));
}

function completeCommand() {
  const value = input.value.trim();
  if (!value.includes(" ")) {
    const matches = Object.keys(commandRegistry).filter((name) => name.startsWith(value));
    if (matches.length === 1) {
      input.value = `${matches[0]} `;
    } else if (matches.length > 1) {
      printLine(matches.join("  "));
    }
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  runCommand(input.value);
  input.value = "";
});

input.addEventListener("keydown", (event) => {
  if (event.key === "ArrowUp") {
    event.preventDefault();
    if (shell.historyIndex > 0) shell.historyIndex -= 1;
    input.value = shell.history[shell.historyIndex] || "";
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (shell.historyIndex < shell.history.length) shell.historyIndex += 1;
    input.value = shell.history[shell.historyIndex] || "";
  }

  if (event.key === "Tab") {
    event.preventDefault();
    completeCommand();
  }
});

updatePrompt();
bootLines.forEach((line) => printLine(line));
window.addEventListener("click", () => input.focus());
