import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { runApp } from "./run.js";
import { appDataDir } from "./window.js";

// Entry point of VeilTrace.exe. It has no console, so failures go to a file.
runApp((url) => {
  const file = process.env.VEILTRACE_URL_FILE;
  if (file) appendFileSync(file, url);
}).then(
  () => process.exit(0),
  (err: unknown) => {
    const text = err instanceof Error ? (err.stack ?? err.message) : String(err);
    appendFileSync(join(appDataDir(), "error.log"), `${new Date().toISOString()} ${text}\n`);
    process.exit(1);
  }
);
