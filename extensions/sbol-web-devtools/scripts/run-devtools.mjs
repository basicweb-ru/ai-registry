import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import path from "node:path";

const platformKey = {
  darwin: "CHROME_DEVTOOLS_BROWSER_PATH_MAC",
  linux: "CHROME_DEVTOOLS_BROWSER_PATH_LINUX",
  win32: "CHROME_DEVTOOLS_BROWSER_PATH_WIN",
}[process.platform];
let executable = process.env.CHROME_DEVTOOLS_BROWSER_PATH || process.env[platformKey];

const hasBrowserOption = process.argv.slice(2).some(arg =>
  /^(--(executable-?path|browser-?url|ws-?endpoint|auto-?connect|channel)|-[euw])(=|$)/i.test(arg)
);
if (executable && !hasBrowserOption) {
  if (process.platform === "win32") {
    executable = executable.replace(/^\/([A-Za-z])\//, "$1:/");
    if (statSync(executable).isDirectory()) executable = path.join(executable, "sberbrowser.exe");
  } else if (process.platform === "darwin" && executable.endsWith(".app")) {
    const bundle = path.join(executable, "Contents");
    const name = execFileSync("/usr/libexec/PlistBuddy", [
      "-c", "Print :CFBundleExecutable", path.join(bundle, "Info.plist")
    ], { encoding: "utf8" }).trim();
    executable = path.join(bundle, "MacOS", name);
  }
  process.argv.push(`--executable-path=${executable}`);
}

await import("../node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js");
