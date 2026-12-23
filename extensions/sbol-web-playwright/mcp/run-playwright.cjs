const path = require("node:path");

// Не открывать браузер
// process.env.PLAYWRIGHT_MCP_HEADLESS ??= "1";

// Playwright accepts the executable through this variable on all platforms.
// Keep its CLI in the foreground so GigaCode owns the stdio connection.
if (!process.env.PLAYWRIGHT_MCP_EXECUTABLE_PATH) {
  const sberBrowser = {
    darwin: "/Applications/SberBrowser.app/Contents/MacOS/SberBrowser",
    linux: "/usr/bin/sberbrowser-browser",
    win32: path.join(process.env.ProgramFiles || "C:\\Program Files", "SberBrowser", "Application", "sberbrowser.exe"),
  };
  if (sberBrowser[process.platform]) {
    process.env.PLAYWRIGHT_MCP_EXECUTABLE_PATH = sberBrowser[process.platform];
  }
}

require("../node_modules/@playwright/mcp/cli.js");
