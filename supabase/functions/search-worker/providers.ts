// Proveedores para leer la Biblioteca de Anuncios de Meta y elección automática según el cupo gratis.
// Apify corre "en diferido" (arranca una corrida y avisa al terminar). Los demás son APIs que se consultan
// página por página: con `http` alcanza con cargar su URL, el encabezado de la clave y los parámetros.

export type Provider = {
  key: string;
  name: string;
  kind: "apify" | "http";
  priority: number;
  enabled: boolean;
  secret_name: string;
  unit: "usd" | "calls";
  free_per_cycle: number;
  min_remaining: number;
  cost_per_ad: number | null;
  config: HttpConfig & { actor?: string };
};

export type HttpConfig = {
  url?: string;
  method?: "GET" | "POST";
  auth_header?: string; // ej. "x-api-key"; si es "Authorization" se manda "Bearer <clave>"
  auth_query?: string; // si la clave va en la URL, ej. "api_key"
  params?: Record<string, string>; // con {q}, {country}, {media}, {media_upper}, {status}
  cursor_param?: string;
  ads_per_call?: number; // estimado, para calcular cuántas consultas hacen falta
};

/** Cuánto le cuesta al proveedor traer `ads` anuncios, en su unidad (USD o consultas). */
export function costOf(p: Provider, ads: number): number {
  if (p.unit === "usd") return ads * (p.cost_per_ad ?? 0.0058);
  return Math.ceil(ads / Math.max(1, p.config.ads_per_call ?? 10));
}

export type ProviderStatus = { key: string; remaining: number; reason?: string };

/**
 * Elige el primer proveedor (por prioridad) que esté prendido, tenga clave y al que le alcance el cupo
 * para esta búsqueda sin bajar de su mínimo. Si ninguno puede, devuelve null y el detalle de cada uno.
 */
export function pickProvider(
  providers: Provider[],
  remainingByKey: Record<string, number>,
  hasKey: (secret: string) => boolean,
  ads: number,
): { provider: Provider | null; checked: ProviderStatus[] } {
  const checked: ProviderStatus[] = [];
  for (const p of [...providers].sort((a, b) => a.priority - b.priority)) {
    const remaining = remainingByKey[p.key] ?? 0;
    if (!p.enabled) {
      checked.push({ key: p.key, remaining, reason: "todavía no está probado" });
      continue;
    }
    if (!hasKey(p.secret_name)) {
      checked.push({ key: p.key, remaining, reason: "falta cargar la clave" });
      continue;
    }
    if (p.kind === "http" && !p.config.url) {
      checked.push({ key: p.key, remaining, reason: "falta configurar su API" });
      continue;
    }
    if (remaining - costOf(p, ads) < p.min_remaining) {
      checked.push({ key: p.key, remaining, reason: "no le alcanza el cupo del mes" });
      continue;
    }
    checked.push({ key: p.key, remaining });
    return { provider: p, checked };
  }
  return { provider: null, checked };
}

// ---------- APIs por página (genérico) ----------

/** Busca, en cualquier parte de la respuesta, la lista de anuncios (objetos con id de la Biblioteca). */
export function findAds(json: unknown): Record<string, any>[] {
  const isAd = (o: any) =>
    o && typeof o === "object" && !Array.isArray(o) && ["ad_archive_id", "adArchiveID", "adArchiveId", "adid"].some((k) => k in o);
  let best: Record<string, any>[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 6 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) {
      // Lista de anuncios, o lista de grupos de anuncios ([[a], [b, c], ...]): se juntan todos
      const ads = v.flatMap((x) => (Array.isArray(x) ? x.filter(isAd) : isAd(x) ? [x] : []));
      if (ads.length > best.length) best = ads;
      // A veces vienen agrupados: [[anuncio, anuncio], ...]
      for (const x of v.slice(0, 50)) walk(x, depth + 1);
      return;
    }
    for (const x of Object.values(v)) walk(x, depth + 1);
  };
  walk(json, 0);
  // Grupos de "collated results": aplanar si hace falta
  return best.flatMap((a) => (Array.isArray(a.collated_results) && !a.snapshot ? a.collated_results : [a]));
}

/** Cuántas consultas le quedan a la cuenta, si la API lo informa en la respuesta (ej. meta.creditsRemaining). */
export function findCreditsLeft(json: unknown): number | null {
  const keys = ["creditsRemaining", "credits_remaining", "remaining_credits", "remainingCredits"];
  let found: number | null = null;
  const walk = (v: unknown, depth: number) => {
    if (found !== null || depth > 3 || !v || typeof v !== "object" || Array.isArray(v)) return;
    for (const k of keys) {
      const c = (v as any)[k];
      if (typeof c === "number") { found = c; return; }
    }
    for (const x of Object.values(v)) walk(x, depth + 1);
  };
  walk(json, 0);
  return found;
}

/** Busca el cursor de la página siguiente (cada API lo nombra distinto). */
export function findCursor(json: unknown): string | null {
  const keys = ["cursor", "next_cursor", "nextCursor", "forward_cursor", "next_page_token", "nextPageToken", "end_cursor"];
  let found: string | null = null;
  const walk = (v: unknown, depth: number) => {
    if (found || depth > 4 || !v || typeof v !== "object" || Array.isArray(v)) return;
    for (const k of keys) {
      const c = (v as any)[k];
      if (typeof c === "string" && c) {
        found = c;
        return;
      }
    }
    for (const x of Object.values(v)) walk(x, depth + 1);
  };
  walk(json, 0);
  return found;
}

/**
 * Deja solo la clave: si en el secreto pegaron el ejemplo entero (curl ... -H "x-api-token: CLAVE"),
 * saca la clave de ahí; si no, le quita espacios y comillas.
 */
export function cleanKey(raw: string, header?: string): string {
  const v = raw.trim();
  if (!/\s/.test(v)) return v.replace(/^["']|["']$/g, "");
  const esc = (header ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const byHeader = header ? v.match(new RegExp(`${esc}\\s*[:=]\\s*(?:Bearer\\s+)?([A-Za-z0-9._~+/=-]{12,})`, "i")) : null;
  if (byHeader) return byHeader[1];
  const tokens = v.match(/[A-Za-z0-9_~-]{20,}/g) ?? [];
  return tokens.sort((x, y) => y.length - x.length)[0] ?? v;
}

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

/** Trae hasta `limit` anuncios de una consulta, página por página. Devuelve los anuncios y cuántas consultas gastó. */
export async function fetchHttpAds(
  cfg: HttpConfig,
  apiKey: string,
  query: { q: string; country: string; media: string },
  limit: number,
  opts: { maxCalls?: number; deadline?: number; fetchFn?: typeof fetch } = {},
): Promise<{ ads: Record<string, any>[]; calls: number; error?: string; creditsLeft?: number | null }> {
  const f = opts.fetchFn ?? fetch;
  apiKey = cleanKey(apiKey, cfg.auth_header ?? cfg.auth_query);
  const vars = {
    q: query.q,
    country: query.country,
    media: query.media === "video" ? "video" : query.media === "image" ? "image" : "all",
    media_upper: query.media === "video" ? "VIDEO" : query.media === "image" ? "IMAGE" : "ALL",
    status: "active",
  };
  const ads: Record<string, any>[] = [];
  let cursor: string | null = null;
  let creditsLeft: number | null = null;
  let calls = 0;
  const maxCalls = opts.maxCalls ?? 10;
  while (ads.length < limit && calls < maxCalls) {
    if (opts.deadline && Date.now() > opts.deadline) break;
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(cfg.params ?? {})) {
      const val = fill(v, vars);
      if (val) params[k] = val;
    }
    if (cursor && cfg.cursor_param) params[cfg.cursor_param] = cursor;
    if (cfg.auth_query) params[cfg.auth_query] = apiKey;
    const headers: Record<string, string> = { accept: "application/json" };
    if (cfg.auth_header) headers[cfg.auth_header] = /^authorization$/i.test(cfg.auth_header) ? `Bearer ${apiKey}` : apiKey;
    const method = cfg.method ?? "GET";
    const url = method === "GET" ? `${cfg.url}?${new URLSearchParams(params)}` : cfg.url!;
    const res = await f(url, {
      method,
      headers: method === "POST" ? { ...headers, "content-type": "application/json" } : headers,
      body: method === "POST" ? JSON.stringify(params) : undefined,
    });
    calls++;
    if (!res.ok) return { ads, calls, creditsLeft, error: `respondió ${res.status}: ${(await res.text()).slice(0, 200)}` };
    const json = await res.json();
    creditsLeft = findCreditsLeft(json) ?? creditsLeft;
    const page = findAds(json);
    if (page.length === 0) break;
    ads.push(...page);
    cursor = findCursor(json);
    if (!cursor) break;
  }
  return { ads: ads.slice(0, limit), calls, creditsLeft };
}
