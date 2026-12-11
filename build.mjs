import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

const out = "dist";
const dev = process.env.TS_DEV === "1";
// The folder stays in place: deleting it makes Chrome mark the loaded
// extension as broken until the user reloads it manually.
await mkdir(out, { recursive: true });
for (const file of await readdir(out)) {
  if (/\.(js|html|css|json)$/.test(file) || file === "icons" || file === "bergamot" || file === "ort") {
    await rm(join(out, file), { recursive: true, force: true });
  }
}

async function build(entrypoints, format) {
  const result = await Bun.build({
    entrypoints,
    outdir: out,
    target: "browser",
    format,
    minify: true,
    sourcemap: false,
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }
}

// Content/background/options stay small and network-free. The ML runtimes are
// bundled only into the offscreen document.
await build(["src/content.ts", "src/background.ts", "src/options.ts", "src/injected.ts"], "iife");
await build(["src/offscreen.ts"], "esm");

const manifest = JSON.parse(await readFile("src/manifest.json", "utf8"));
if (dev) {
  manifest.name += " (dev)";
  for (const script of manifest.content_scripts) {
    script.matches.push("http://127.0.0.1/*", "http://localhost/*");
  }
  manifest.host_permissions.push("http://127.0.0.1/*", "http://localhost/*");
  manifest.web_accessible_resources[0].matches.push("http://127.0.0.1/*", "http://localhost/*");
}
await writeFile(`${out}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);

for (const file of ["src/options.html", "src/offscreen.html", "src/ui.css"]) {
  await cp(file, `${out}/${file.split("/").pop()}`);
}
await cp("src/icons", `${out}/icons`, { recursive: true });

// Executable code is shipped, never fetched: MV3 forbids remote code.
await mkdir(`${out}/bergamot`, { recursive: true });
for (const file of [
  "translator-worker.js",
  "bergamot-translator-worker.js",
  "bergamot-translator-worker.wasm",
]) {
  await cp(`node_modules/@mkljczk/bergamot-translator/worker/${file}`, `${out}/bergamot/${file}`);
}

// onnxruntime-web loads these next to each other; wasmPaths points here.
await mkdir(`${out}/ort`, { recursive: true });
for (const variant of ["", ".jsep", ".asyncify", ".jspi"]) {
  for (const extension of ["mjs", "wasm"]) {
    const file = `ort-wasm-simd-threaded${variant}.${extension}`;
    await cp(`node_modules/onnxruntime-web/dist/${file}`, `${out}/ort/${file}`);
  }
}

const contentSize = (await stat(`${out}/content.js`)).size;
if (contentSize > 300_000) {
  console.error(`content.js is ${contentSize} bytes; the ML runtimes must stay out of it.`);
  process.exit(1);
}
const offscreenSize = (await stat(`${out}/offscreen.js`)).size;

console.log(
  `built -> dist/${dev ? " (dev origin enabled)" : ""} · content ${Math.round(contentSize / 1024)} KB · offscreen ${Math.round(offscreenSize / 1024)} KB`,
);
