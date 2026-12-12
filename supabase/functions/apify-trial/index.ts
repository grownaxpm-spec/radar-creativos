// Prueba un actor de Apify con UNA corrida chica y con tope de gasto, para comparar scrapers baratos.
// action "info": precio y parámetros del actor. action "run": lo corre y devuelve costo, cantidad y una muestra recortada.
// Protegido con el token del conector (app_secrets.mcp_token).
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const T = Deno.env.get("APIFY_TOKEN");
const API = "https://api.apify.com/v2";
const j = (p: string, init?: RequestInit) =>
  fetch(`${API}${p}${p.includes("?") ? "&" : "?"}token=${T}`, init).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Recorta textos largos para que la muestra sea liviana
const trim = (v: unknown, d = 0): unknown =>
  typeof v === "string" ? (v.length > 140 ? v.slice(0, 140) + "…" : v)
  : Array.isArray(v) ? v.slice(0, 2).map((x) => trim(x, d + 1))
  : v && typeof v === "object" ? (d > 5 ? "{…}" : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trim(x, d + 1)])))
  : v;

Deno.serve(async (req) => {
  try {
    const body = await req.json().catch(() => ({}));
    const { data: sec } = await db.from("app_secrets").select("value").eq("name", "mcp_token").maybeSingle();
    if (!sec || body.token !== sec.value) return new Response("Not found", { status: 404 });
    const actor = String(body.actor ?? "").replace("/", "~");
    if (body.action === "info") {
      const a = (await j(`/acts/${actor}`)).json?.data ?? {};
      const b = (await j(`/acts/${actor}/builds/default`)).json?.data ?? {};
      let schema: any = null;
      try { schema = JSON.parse(b.inputSchema ?? "null"); } catch { /* sin esquema */ }
      const props = Object.fromEntries(
        Object.entries(schema?.properties ?? {}).map(([k, v]: [string, any]) => [k, { type: v.type, editor: v.editor, enum: v.enum?.slice(0, 12), default: v.default, prefill: v.prefill, desc: String(v.description ?? "").slice(0, 160) }]),
      );
      return Response.json({ id: a.id, title: a.title, users: a.stats?.totalUsers, runs30: a.stats?.publicActorRunStats30Days, pricing: (a.pricingInfos ?? []).slice(-1), required: schema?.required, props });
    }
    if (body.action === "run") {
      const cap = Math.min(Number(body.max_usd) || 0.05, 0.1);
      const start = await j(`/acts/${actor}/runs?maxItems=${Number(body.max_items) || 20}&maxTotalChargeUsd=${cap.toFixed(2)}&timeout=110`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body.input ?? {}),
      });
      if (start.status >= 300) return Response.json({ error: "no arrancó", status: start.status, detail: JSON.stringify(start.json).slice(0, 500) });
      const run = start.json.data;
      const t0 = Date.now();
      let d = run;
      while (Date.now() - t0 < 115_000 && !["SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"].includes(d.status)) {
        await sleep(4000);
        d = (await j(`/actor-runs/${run.id}`)).json?.data ?? d;
      }
      if (!["SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"].includes(d.status)) await j(`/actor-runs/${run.id}/abort`, { method: "POST" });
      await sleep(2500);
      d = (await j(`/actor-runs/${run.id}`)).json?.data ?? d;
      const items: any[] = (await fetch(`${API}/datasets/${run.defaultDatasetId}/items?clean=true&format=json&limit=60&token=${T}`).then((r) => r.json()).catch(() => [])) ?? [];
      const s = items.map((x) => JSON.stringify(x));
      return Response.json({
        status: d.status, secs: d.stats?.runTimeSecs, usageTotalUsd: d.usageTotalUsd, charged: d.chargedEventCounts, pricing: d.pricingInfo?.pricingModel,
        items: items.length,
        with_video_hd: s.filter((x) => /video_hd_url"\s*:\s*"http|videoHdUrl"\s*:\s*"http/.test(x)).length,
        with_video_sd: s.filter((x) => /video_sd_url"\s*:\s*"http|videoSdUrl"\s*:\s*"http/.test(x)).length,
        with_any_mp4: s.filter((x) => /\.mp4/.test(x)).length,
        with_image: s.filter((x) => /original_image_url"\s*:\s*"http|originalImageUrl"\s*:\s*"http/.test(x)).length,
        with_snapshot: items.filter((x) => x?.snapshot).length,
        with_body: items.filter((x) => x?.snapshot?.body?.text || x?.body?.text || typeof x?.body === "string" || x?.body_text || x?.adText).length,
        pages: [...new Set(items.map((x) => x?.page_name ?? x?.pageName ?? x?.snapshot?.page_name))].slice(0, 12),
        first_keys: items[0] ? Object.keys(items[0]) : [],
        snapshot_keys: items[0]?.snapshot ? Object.keys(items[0].snapshot) : [],
        samples: items.slice(0, 2).map((x) => trim(x)),
      });
    }
    return Response.json({ error: "action: info | run" });
  } catch (e) {
    return Response.json({ crash: String((e as Error)?.message ?? e).replace(/[A-Za-z0-9_~-]{24,}/g, "[oculto]").slice(0, 600) });
  }
});
