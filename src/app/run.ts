import { startAppServer } from "./server.js";
import { openWindow } from "./window.js";

/** Opens the window and resolves when it is closed. */
export async function runApp(announce?: (url: string) => void): Promise<void> {
  let finish = () => {};
  const closed = new Promise<void>((done) => (finish = done));
  const server = await startAppServer({ onIdle: finish });
  announce?.(server.url);
  if (!process.env.VEILTRACE_NO_WINDOW) await openWindow(server.url);
  await closed;
  server.close();
}
