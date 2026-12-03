import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./", import.meta.url));
const target = process.argv[2] && realpathSync(process.argv[2]);
const sha = process.argv[3];
if (!target || !/^[\da-f]{40}$/i.test(sha ?? "")) {
  throw new Error("Uso: node prepara-sites.mjs <checkout Sites> <SHA GitHub>");
}
const relativeTarget = relative(realpathSync(root), target);
if (!relativeTarget || (!relativeTarget.startsWith("..") && !isAbsolute(relativeTarget))) {
  throw new Error("Usa un checkout Sites distinto dalla copia GitHub.");
}
const git = (directory, args, encoding = "utf8") =>
  execFileSync("git", ["-C", directory, ...args], { encoding, maxBuffer: 32 * 1024 * 1024 });
const hosting = readFileSync(resolve(root, ".sites-local", "hosting.json"), "utf8");
const deployed = JSON.parse(readFileSync(resolve(target, ".openai", "hosting.json"), "utf8"));
const local = JSON.parse(hosting);
if (!local.project_id || deployed.project_id !== local.project_id ||
    realpathSync(git(target, ["rev-parse", "--show-toplevel"]).trim()) !== target) {
  throw new Error("Il checkout Sites non corrisponde al sito configurato.");
}
if (git(target, ["status", "--porcelain"]).trim()) {
  throw new Error("Il checkout Sites contiene modifiche locali.");
}

const code = ["build.mjs", "worker.mjs", "site", "drizzle"];
const files = git(root, ["ls-tree", "-r", "--name-only", "-z", sha, "--", ...code]).split("\0").filter(Boolean);
const paths = new Set(files);
const previous = git(target, ["ls-files", "-z", "--", ...code]).split("\0").filter(Boolean);
const removed = previous.filter(path => !paths.has(path));
if (removed.length) git(target, ["rm", "--", ...removed]);
for (const path of files) {
  const contents = git(root, ["show", sha + ":" + path], "buffer");
  const output = resolve(target, path);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, contents);
}
copyFileSync(resolve(root, ".sites-local", "hosting.json"), resolve(target, ".openai", "hosting.json"));
const noticeConfig = resolve(root, "notices", "config.json");
const notices = JSON.parse(readFileSync(noticeConfig, "utf8"));
const noticeTarget = resolve(target, "notices");
mkdirSync(noticeTarget, { recursive: true });
for (const versions of Object.values(notices)) {
  for (const { file, preview } of versions) {
    for (const name of [file, preview].filter(Boolean)) {
      if (!/^[\w.-]+\.(?:pdf|png)$/i.test(name)) throw new Error("Nome informativa non valido.");
      copyFileSync(resolve(root, "notices", name), resolve(noticeTarget, name));
    }
  }
}
copyFileSync(noticeConfig, resolve(noticeTarget, "config.json"));
console.log("Checkout Sites preparato dal commit", sha);
