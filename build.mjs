import { cp, mkdir, rm } from "node:fs/promises";

const out = "dist";
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const result = await Bun.build({
  entrypoints: [
    "src/content.ts",
    "src/background.ts",
    "src/popup.ts",
    "src/options.ts",
  ],
  outdir: out,
  target: "browser",
  format: "iife",
  minify: true,
  sourcemap: false,
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

for (const file of [
  "src/manifest.json",
  "src/popup.html",
  "src/options.html",
  "src/ui.css",
]) {
  await cp(file, `${out}/${file.split("/").pop()}`);
}
await cp("src/icons", `${out}/icons`, { recursive: true });

console.log("built -> dist/");
