/**
 * Génère les fichiers de liens d'application à partir des vrais identifiants.
 *
 *   ANDROID_SHA256="AA:BB:…[,CC:DD:…]" node scripts/gen-app-links.mjs
 *   APPLE_TEAM_ID="ABCDE12345"          node scripts/gen-app-links.mjs
 *
 * ANDROID_SHA256 : empreinte(s) du certificat qui signe l'APK distribué
 * (Play Console > Intégrité de l'application, ou `keytool -list -v`).
 * TWA_SHA256     : idem pour la TWA, si elle est publiée.
 * Un fichier dont la variable est absente n'est pas modifié.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ANDROID_PACKAGE = "com.unisoft.akibaone";
const TWA_PACKAGE = "com.akibaone.portal.twa";
const IOS_BUNDLE = "com.akibaone.portal";
const IOS_PATHS = ["/app/*", "/invite/*", "/r/*", "/c/*", "/t/*", "/chat/*", "/register"];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function write(name, value) {
  const path = fileURLToPath(new URL(`../public/.well-known/${name}`, import.meta.url));
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
  console.log(`écrit : public/.well-known/${name}`);
}

function fingerprints(variable) {
  const list = (process.env[variable] ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  for (const f of list) {
    if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f)) {
      fail(`${variable} : empreinte SHA-256 invalide « ${f} »`);
    }
  }
  return list;
}

const android = [
  [ANDROID_PACKAGE, fingerprints("ANDROID_SHA256")],
  [TWA_PACKAGE, fingerprints("TWA_SHA256")],
].filter(([, list]) => list.length > 0);

const team = process.env.APPLE_TEAM_ID?.trim();
if (team && !/^[A-Z0-9]{10}$/.test(team)) fail("APPLE_TEAM_ID : 10 caractères attendus");

if (android.length === 0 && !team) {
  fail("Rien à faire : définir ANDROID_SHA256, TWA_SHA256 ou APPLE_TEAM_ID.");
}

if (android.length > 0) {
  if (!android.some(([name]) => name === ANDROID_PACKAGE)) {
    fail("ANDROID_SHA256 est requis : sans lui, l'app Android perdrait ses liens.");
  }
  write(
    "assetlinks.json",
    android.map(([package_name, sha256_cert_fingerprints]) => ({
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name, sha256_cert_fingerprints },
    })),
  );
}

if (team) {
  const appID = `${team}.${IOS_BUNDLE}`;
  write("apple-app-site-association", {
    applinks: { apps: [], details: [{ appID, paths: IOS_PATHS }] },
    webcredentials: { apps: [appID] },
  });
}
