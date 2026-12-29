/**
 * Builds VeilTrace.exe: the app and the Node.js runtime in one file.
 * Runs on Windows: npm run build:exe
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { inject } from "postject";
import { rcedit } from "rcedit";

const OUT = "build/VeilTrace.exe";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
mkdirSync("build", { recursive: true });

await build({
  entryPoints: ["src/app/main.ts"],
  outfile: "build/app.cjs",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
});
writeFileSync(
  "build/sea.json",
  JSON.stringify({
    main: "build/app.cjs",
    output: "build/app.blob",
    disableExperimentalSEAWarning: true,
  })
);
execFileSync(process.execPath, ["--experimental-sea-config", "build/sea.json"], {
  stdio: "inherit",
});

copyFileSync(process.execPath, OUT);
await rcedit(OUT, {
  icon: "docs/icon.ico",
  "file-version": version,
  "product-version": version,
  "version-string": {
    ProductName: "VeilTrace",
    FileDescription: "VeilTrace",
    CompanyName: "VeilTrace",
    OriginalFilename: "VeilTrace.exe",
    InternalName: "VeilTrace",
  },
});
await inject(OUT, "NODE_SEA_BLOB", readFileSync("build/app.blob"), {
  sentinelFuse: "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
});

// Mark it as a window program, so that no black console opens beside it.
const exe = readFileSync(OUT);
const pe = exe.readUInt32LE(0x3c);
if (exe.toString("latin1", pe, pe + 4) !== "PE\0\0") throw new Error("Not a PE file");
const subsystem = pe + 4 + 20 + 68;
if (exe.readUInt16LE(subsystem) !== 3) throw new Error("Unexpected subsystem");
exe.writeUInt16LE(2, subsystem);
writeFileSync(OUT, exe);
console.log(`${OUT} ${(exe.length / 1e6).toFixed(0)} MB`);
