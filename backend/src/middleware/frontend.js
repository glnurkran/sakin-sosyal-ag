// Ön yüz dosyalarını hızlı dağıtır; derleme adımı ve ek paket yok.
//  - HTML her seferinde sorulur; içindeki css/js/img adreslerine sürüm eklenir: /v/<sürüm>/js/api.js
//  - Sürümlü dosyalar bir yıl tarayıcıda saklanır, sayfa geçişlerinde yeniden istenmez.
//    Herhangi bir ön yüz dosyası değişince sürüm de değişir, yani eski dosya takılı kalmaz (sunucu yeniden başlamasa da).
//    Modüller birbirini göreli yolla çağırdığı için hepsi aynı sürüm klasöründen gelir.
//  - Sayfanın kullanacağı modüller <head> içinde önceden bildirilir (modulepreload); ilk açılışta da sırayla beklenmez.
import express from "express";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { hideDevFiles } from "./security.js";

const ASSET_DIRS = ["css", "js", "img"];
const VERSION_CHECK_MS = 1000; // dosya zamanlarına en fazla saniyede bir bakılır
const STATIC_IMPORT = /^\s*(?:import|export)\b(?:[^;"']*?\bfrom)?\s*["'](\.{1,2}\/[^"']+)["']/gm;

export function createFrontend(dir) {
  let version = "";
  let checkedAt = 0;
  const pages = new Map(); // dosya adı → hazır HTML (sürüm değişince boşalır)

  function currentVersion() {
    const now = Date.now();
    if (version && now - checkedAt < VERSION_CHECK_MS) return version;
    checkedAt = now;
    const hash = createHash("sha1");
    const add = (path) => {
      const { mtimeMs, size } = statSync(join(dir, path));
      hash.update(`${path}:${mtimeMs}:${size};`);
    };
    const walk = (folder) => {
      for (const entry of readdirSync(join(dir, folder), { withFileTypes: true })) {
        const path = posix.join(folder, entry.name);
        if (entry.isDirectory()) walk(path);
        else add(path);
      }
    };
    ASSET_DIRS.forEach(walk);
    readdirSync(dir).filter((name) => name.endsWith(".html")).forEach(add);
    const next = hash.digest("hex").slice(0, 12);
    if (next !== version) {
      version = next;
      pages.clear();
    }
    return version;
  }

  /** Bir modülün (dolaylı olanlar dahil) statik olarak çağırdığı dosyalar. */
  function dependenciesOf(entry) {
    const found = new Set();
    const visit = (file) => {
      for (const [, target] of readFileSync(join(dir, file), "utf8").matchAll(STATIC_IMPORT)) {
        const path = posix.join(posix.dirname(file), target);
        if (path === entry || found.has(path)) continue;
        found.add(path);
        visit(path);
      }
    };
    visit(entry);
    return [...found];
  }

  function buildPage(name) {
    const base = `/v/${version}/`;
    const html = readFileSync(join(dir, name), "utf8");
    const entry = /<script type="module" src="([^"]+)"/.exec(html)?.[1];
    const preloads = entry
      ? dependenciesOf(entry).map((path) => `  <link rel="modulepreload" href="${base}${path}">\n`).join("")
      : "";
    return html
      .replace(/\b(href|src)="((?:css|js|img)\/[^"]+)"/g, (_, attr, path) => `${attr}="${base}${path}"`)
      .replace("</head>", () => `${preloads}</head>`);
  }

  function sendPage(req, res, next) {
    const name = req.path === "/" ? "index.html" : req.path.slice(1);
    if (!["GET", "HEAD"].includes(req.method) || !/^[a-z-]+\.html$/.test(name)) return next();
    currentVersion();
    if (!pages.has(name)) {
      if (!readdirSync(dir).includes(name)) return next();
      pages.set(name, buildPage(name));
    }
    res.set("Cache-Control", "no-cache").type("html").send(pages.get(name));
  }

  const router = express.Router();
  const assets = express.static(dir, {
    index: false,
    cacheControl: false,
    setHeaders: (res) => res.set("Cache-Control", res.locals.assetCache),
  });

  router.use("/v/:version", (req, res, next) => {
    if (!ASSET_DIRS.includes(req.path.split("/")[1])) return next();
    // Eski bir sürüm adresiyle gelen istek güncel dosyayı alır ama saklamaz
    res.locals.assetCache = req.params.version === currentVersion() ? "public, max-age=31536000, immutable" : "no-cache";
    hideDevFiles(req, res, (err) => (err ? next(err) : assets(req, res, next)));
  });

  router.use(hideDevFiles);
  router.use(sendPage);
  router.use(express.static(dir)); // sürümsüz adresler (ör. menüdeki logo) çalışmaya devam eder
  return router;
}
