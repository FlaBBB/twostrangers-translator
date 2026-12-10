import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const out = "dist";
const dev = process.env.TS_DEV === "1";
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const result = await Bun.build({
  entrypoints: ["src/content.ts", "src/background.ts", "src/popup.ts", "src/options.ts"],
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

const manifest = JSON.parse(await readFile("src/manifest.json", "utf8"));
if (dev) {
  manifest.name += " (dev)";
  manifest.content_scripts[0].matches.push("http://127.0.0.1/*", "http://localhost/*");
  manifest.host_permissions.push("http://127.0.0.1/*", "http://localhost/*");
}
await writeFile(`${out}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);

for (const file of ["src/popup.html", "src/options.html", "src/ui.css"]) {
  await cp(file, `${out}/${file.split("/").pop()}`);
}
await cp("src/icons", `${out}/icons`, { recursive: true });

console.log(`built -> dist/${dev ? " (dev origin enabled)" : ""}`);
