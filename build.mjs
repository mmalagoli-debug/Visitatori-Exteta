import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("./", import.meta.url);
const source = async file => readFile(new URL(file, root));
const assets = {};
for (const [path, file, type] of [
  ["/", "index.html", "text/html"],
  ["/site.css", "site.css", "text/css"],
  ["/site.js", "site.js", "text/javascript"],
]) {
  assets[path] = [type + "; charset=utf-8", (await source("site/" + file)).toString("utf8")];
}
assets["/exteta-logo.png"] = ["image/png", (await source("site/exteta-logo.png")).toString("base64")];

let config = {};
try {
  config = JSON.parse((await source("notices/config.json")).toString("utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const notices = {};
const noticeFiles = {};
const noticePreviews = {};
for (const lang of ["it", "en"]) {
  for (const item of config[lang] ?? []) {
    if (!/^[\w.-]+\.pdf$/i.test(item.file) || typeof item.consent !== "string" || !item.consent.trim()) {
      throw new Error("Configurazione dell'informativa non valida (" + lang + ")");
    }
    const content = await source("notices/" + item.file);
    if (content.subarray(0, 5).toString() !== "%PDF-") throw new Error("PDF non valido: " + item.file);
    const hash = createHash("sha256").update(content).digest("hex");
    noticeFiles[hash] = content.toString("base64");
    if (item.preview) {
      if (!/^[\w.-]+\.png$/i.test(item.preview)) throw new Error("Anteprima non valida (" + lang + ")");
      const preview = await source("notices/" + item.preview);
      if (preview.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
        throw new Error("PNG non valido: " + item.preview);
      }
      noticePreviews[hash] = preview.toString("base64");
    }
    notices[lang] = { hash, consent: item.consent.trim(), hasPreview: Boolean(item.preview) };
  }
}

await Promise.all(["dist/.openai/", "dist/server/"].map(folder => mkdir(new URL(folder, root), { recursive: true })));
const bundle = [
  "const assets = " + JSON.stringify(assets) + ";",
  "const notices = " + JSON.stringify(notices) + ";",
  "const noticeFiles = " + JSON.stringify(noticeFiles) + ";",
  "const noticePreviews = " + JSON.stringify(noticePreviews) + ";",
  (await source("worker.mjs")).toString("utf8"),
].join("\n");
await writeFile(new URL("dist/server/index.js", root), bundle, "utf8");
await copyFile(new URL(".openai/hosting.json", root), new URL("dist/.openai/hosting.json", root));
console.log("Worker pronto:", fileURLToPath(new URL("dist/server/index.js", root)));
