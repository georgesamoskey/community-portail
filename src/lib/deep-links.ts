/**
 * Mapping deep links natifs (DeepLinkResolver / NotificationRouteResolver)
 * → routes portail.
 */

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function portalPathFromNativeDeepLink(
  pathname: string,
  search = "",
): string | null {
  const parts = pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);

  // /c/:id[/cotiser]
  if (parts[0] === "c" && parts[1] && UUID.test(parts[1])) {
    const id = parts[1];
    if (parts[2] === "cotiser" || q.get("declare") === "1") {
      return `/app/contributions/${id}?declare=1`;
    }
    const cot = q.get("cotisation");
    return cot
      ? `/app/contributions/${id}?cotisation=${encodeURIComponent(cot)}`
      : `/app/contributions/${id}`;
  }

  // /t/:id[/pay]
  if (parts[0] === "t" && parts[1] && UUID.test(parts[1])) {
    const id = parts[1];
    if (parts[2] === "pay" || q.get("openPay") === "true" || q.get("openPay") === "1") {
      return `/app/tontines/${id}?openPay=1`;
    }
    return `/app/tontines/${id}`;
  }

  // /chat/:roomId
  if (parts[0] === "chat" && parts[1] && UUID.test(parts[1])) {
    return `/app/chat?room=${encodeURIComponent(parts[1])}`;
  }

  // Native-style path aliases already under /app
  if (parts[0] === "declare_cotisation" && parts[1] && UUID.test(parts[1])) {
    return `/app/contributions/${parts[1]}?declare=1`;
  }
  if (parts[0] === "contribution_detail" && parts[1] && UUID.test(parts[1])) {
    return `/app/contributions/${parts[1]}`;
  }
  if (parts[0] === "tontine_detail" && parts[1] && UUID.test(parts[1])) {
    const open =
      q.get("openPay") === "true" || q.get("openPay") === "1" ? "?openPay=1" : "";
    return `/app/tontines/${parts[1]}${open}`;
  }
  if (parts[0] === "chat_room" && parts[1] && UUID.test(parts[1])) {
    return `/app/chat?room=${encodeURIComponent(parts[1])}`;
  }

  return null;
}

/** Domaines dont les liens d'invitation sont acceptés (comme l'app Android). */
const APP_HOSTS = ["akibaone.duckdns.org", "app.cagnotte.africa"];
const TOKEN = /^[A-Za-z0-9_-]{4,128}$/;
const TONTINE_CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;

function invitePath(parts: string[], ref: string | null): string | null {
  const [head, value] = parts;
  if (head === "invite" && value && TOKEN.test(value)) return `/invite/${value}`;
  const code = head === "r" ? value : head === "register" || head === "ref" ? (ref ?? value) : null;
  if (code && TOKEN.test(code)) return `/register?ref=${code}`;
  return null;
}

/** Découpe `https://hôte/a/b`, `cagnotte://a/b` ou `web+akiba://a/b`. */
function appLinkParts(
  raw: string,
  extraHosts: string[],
): { parts: string[]; query: URLSearchParams } | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const custom = url.protocol === "cagnotte:" || url.protocol === "web+akiba:";
  const web =
    (url.protocol === "https:" || url.protocol === "http:") &&
    [...APP_HOSTS, ...extraHosts].includes(url.host);
  if (!custom && !web) return null;
  // Schéma personnalisé : le premier segment peut être lu comme un hôte.
  const path = custom
    ? url.href.slice(url.protocol.length).split(/[?#]/)[0]
    : url.pathname;
  const parts = path.split("/").filter(Boolean);
  return { parts: parts[0] === "app" ? parts.slice(1) : parts, query: url.searchParams };
}

/**
 * Invitation ou parrainage contenu dans un texte partagé : lien reconnu, ou
 * code de tontine seul. Retourne un chemin du portail.
 */
export function inviteRouteFromText(
  text: string,
  extraHosts: string[] = [],
): string | null {
  const raw = text.trim();
  if (!raw || raw.length > 2000) return null;
  for (const match of raw.matchAll(/(?:https?|cagnotte|web\+akiba):[^\s]+/gi)) {
    const link = appLinkParts(match[0].replace(/[.,);]+$/, ""), extraHosts);
    const route = link && invitePath(link.parts, link.query.get("ref"));
    if (route) return route;
  }
  return TONTINE_CODE.test(raw) ? `/invite/${raw}` : null;
}

/** Cible d'un lien `web+akiba:` ouvert par le système. Toujours interne. */
export function portalPathFromAppLink(uri: string): string {
  const link = appLinkParts(uri.trim(), []);
  if (!link) return "/app";
  const { parts, query } = link;
  const ticket = query.get("ticket");
  if ((parts[0] === "auth" || parts[0] === "bridge") && ticket) {
    return `/auth/bridge?ticket=${encodeURIComponent(ticket)}`;
  }
  const invite = invitePath(parts, query.get("ref"));
  if (invite) return invite;
  const search = query.toString();
  const native = portalPathFromNativeDeepLink(
    `/${parts.join("/")}`,
    search ? `?${search}` : "",
  );
  return native ?? "/app";
}
