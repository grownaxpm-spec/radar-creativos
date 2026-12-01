// Prueba un proveedor de la tabla scrape_providers con UNA consulta y cuenta qué trae:
// cuántos anuncios, si tienen texto, video o imagen que la herramienta entienda. Protegido con el token del conector.
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { fetchHttpAds } from "./providers.ts";
import { normalizeAd } from "./normalize.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  try {
    return await run(req);
  } catch (e) {
    // Nunca devolver claves en un error
    const msg = String((e as Error)?.stack ?? e).replace(/[A-Za-z0-9_~-]{24,}/g, "[oculto]");
    return Response.json({ crash: msg.slice(0, 800) });
  }
});

async function run(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { data: sec } = await db.from("app_secrets").select("value").eq("name", "mcp_token").maybeSingle();
  if (!sec || body.token !== sec.value) return new Response("Not found", { status: 404 });
  const { data: p } = await db.from("scrape_providers").select("*").eq("key", body.provider).maybeSingle();
  if (!p) return Response.json({ error: "No existe el proveedor" });
  const key = Deno.env.get(p.secret_name);
  if (!key) return Response.json({ error: `Falta el secreto ${p.secret_name}` });
  // Pedimos la primera página cruda para ver la forma de la respuesta
  const raw: { status?: number; keys?: string[]; sample?: string } = {};
  const r = await fetchHttpAds(p.config, key, { q: body.q ?? "zapatos", country: body.country ?? "AR", media: "all" }, 50, {
    maxCalls: 1,
    fetchFn: async (url, init) => {
      const res = await fetch(url, init);
      const txt = await res.text();
      raw.status = res.status;
      try { raw.keys = Object.keys(JSON.parse(txt)); } catch { /* no es JSON */ }
      raw.sample = txt.slice(0, 1500);
      return new Response(txt, { status: res.status });
    },
  });
  const ads = r.ads.map((a) => normalizeAd(a, body.country ?? "AR")).filter(Boolean);
  return Response.json({
    calls: r.calls,
    error: r.error,
    raw_status: raw.status,
    raw_keys: raw.keys,
    ads_found: r.ads.length,
    normalized: ads.length,
    with_body: ads.filter((a) => a!.body).length,
    with_video: ads.filter((a) => a!.media.some((m) => m.type === "video")).length,
    with_image: ads.filter((a) => a!.media.some((m) => m.type === "image")).length,
    catalog: ads.filter((a) => a!.is_catalog).length,
    first_ad_keys: r.ads[0] ? Object.keys(r.ads[0]) : [],
    first_snapshot_keys: r.ads[0]?.snapshot ? Object.keys(r.ads[0].snapshot) : [],
    sample: r.ads.length ? undefined : raw.sample,
  });
}
