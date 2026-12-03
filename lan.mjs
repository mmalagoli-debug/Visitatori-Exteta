import { readFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:https";
import { isIPv4 } from "node:net";
import { Readable } from "node:stream";
import { DatabaseSync } from "node:sqlite";
import worker from "./dist/server/index.js";

const { LOGIN_PASSWORD, REGISTER_ORIGIN, REGISTER_TLS_CERT, REGISTER_TLS_KEY } = process.env;
const bind = process.env.REGISTER_BIND || "127.0.0.1";
const origin = new URL(REGISTER_ORIGIN);
const [first, second] = bind.split(".").map(Number);
const isPrivate = isIPv4(bind) && (first === 127 || first === 10 ||
  (first === 192 && second === 168) || (first === 172 && second >= 16 && second <= 31));

if (!LOGIN_PASSWORD || !REGISTER_TLS_CERT || !REGISTER_TLS_KEY ||
    !isPrivate || origin.protocol !== "https:" || origin.href !== origin.origin + "/") {
  throw new Error("Configurare password, certificato HTTPS, origine e indirizzo IPv4 privato.");
}

const tls = { cert: readFileSync(REGISTER_TLS_CERT), key: readFileSync(REGISTER_TLS_KEY), minVersion: "TLSv1.2" };
const dataDir = new URL("./data/", import.meta.url);
mkdirSync(dataDir, { recursive: true });
const sqlite = new DatabaseSync(new URL("registro.sqlite", dataDir));
sqlite.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;");
sqlite.exec("CREATE TABLE IF NOT EXISTS applied_migrations (name TEXT PRIMARY KEY);");
const journal = JSON.parse(readFileSync(new URL("./drizzle/meta/_journal.json", import.meta.url), "utf8"));
sqlite.exec("BEGIN IMMEDIATE");
try {
  for (const { tag } of journal.entries) {
    if (sqlite.prepare("SELECT 1 FROM applied_migrations WHERE name = ?").get(tag)) continue;
    sqlite.exec(readFileSync(new URL("./drizzle/" + tag + ".sql", import.meta.url), "utf8"));
    sqlite.prepare("INSERT INTO applied_migrations (name) VALUES (?)").run(tag);
  }
  sqlite.exec("COMMIT");
} catch (error) {
  sqlite.exec("ROLLBACK");
  throw error;
}

const env = {
  LOGIN_PASSWORD,
  DB: {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind(...args) {
          return {
            run: () => ({ meta: statement.run(...args) }),
            first: () => statement.get(...args),
            all: () => ({ results: statement.all(...args) }),
          };
        },
      };
    },
  },
};

createServer(tls, async (incoming, outgoing) => {
  if (incoming.headers.host !== origin.host || !incoming.url?.startsWith("/") || /^\/[/\\]/.test(incoming.url)) {
    outgoing.writeHead(421).end();
    return;
  }
  try {
    const headers = new Headers(incoming.headers);
    headers.set("CF-Connecting-IP", incoming.socket.remoteAddress);
    const hasBody = !["GET", "HEAD"].includes(incoming.method);
    const request = new Request(origin.origin + incoming.url, {
      method: incoming.method, headers, ...(hasBody ? { body: Readable.toWeb(incoming), duplex: "half" } : {}),
    });
    const result = await worker.fetch(request, env);
    outgoing.writeHead(result.status, Object.fromEntries(result.headers));
    outgoing.end(Buffer.from(await result.arrayBuffer()));
  } catch {
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end();
  }
}).listen(Number(origin.port || 443), bind, () => console.log("Registro in ascolto su " + origin.origin));
