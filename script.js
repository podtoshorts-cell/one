const output = document.getElementById("output");
const form = document.getElementById("commandForm");
const input = document.getElementById("commandInput");

const bootLines = [
  "Initializing secure terminal interface...",
  "Loading kernel modules...",
  "Boot sequence complete.",
  "Type 'help' to see available commands.",
];

const commands = {
  help: () => [
    "Available commands:",
    "help      show this message",
    "whoami    print current user",
    "uname     show fake linux system info",
    "ls        list files",
    "pwd       print working directory",
    "clear     clear the terminal",
    "hack      display hacker animation",
    "date      show current date/time",
  ],
  whoami: () => ["root"],
  uname: () => ["Linux blackbox 6.6.6-hacker #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux"],
  ls: () => ["bin  etc  home  var  usr  scripts  shadow.db"],
  pwd: () => ["/root"],
  date: () => [new Date().toString()],
  hack: () => [
    "Bypassing firewall...",
    "Injecting payload...",
    "Access granted ✅",
  ],
};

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

  printLine(value, "prompt-line");

  if (value === "clear") {
    output.innerHTML = "";
    return;
  }

  const handler = commands[value];
  if (!handler) {
    printLine(`command not found: ${value}`, "error");
    return;
  }

  handler().forEach((line) => printLine(line));
}

bootLines.forEach((line) => printLine(line));

form.addEventListener("submit", (event) => {
  event.preventDefault();
  runCommand(input.value);
  input.value = "";
});

window.addEventListener("click", () => input.focus());
