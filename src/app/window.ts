import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

/** Where the app keeps its window profile and error log. */
export function appDataDir(): string {
  const dir = join(process.env.LOCALAPPDATA ?? join(homedir() || tmpdir(), ".cache"), "VeilTrace");
  mkdirSync(dir, { recursive: true });
  return dir;
}

function findBrowser(): string | undefined {
  const candidates =
    process.platform === "win32"
      ? [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA]
          .filter((root): root is string => Boolean(root))
          .flatMap((root) => [
            join(root, "Microsoft", "Edge", "Application", "msedge.exe"),
            join(root, "Google", "Chrome", "Application", "chrome.exe"),
          ])
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
          ]
        : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"];
  return candidates.find((path) => existsSync(path));
}

function launch(command: string, args: string[]): Promise<boolean> {
  return new Promise((done) => {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    child.once("error", () => done(false));
    child.once("spawn", () => {
      child.unref();
      done(true);
    });
  });
}

/** Opens a small window without tabs, or the default browser if that fails. */
export async function openWindow(url: string): Promise<boolean> {
  const browser = findBrowser();
  if (
    browser &&
    (await launch(browser, [
      `--app=${url}`,
      `--user-data-dir=${join(appDataDir(), "window")}`,
      "--window-size=540,780",
      "--no-first-run",
      "--no-default-browser-check",
    ]))
  ) {
    return true;
  }
  if (process.platform === "win32") {
    return launch("rundll32.exe", ["url.dll,FileProtocolHandler", url]);
  }
  return launch(process.platform === "darwin" ? "open" : "xdg-open", [url]);
}
