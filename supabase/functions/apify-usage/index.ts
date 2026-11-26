// Lee de Apify el consumo real: límites del ciclo, uso mensual por servicio y costo de cada corrida.
// Protegido con el token del conector (app_secrets.mcp_token). Solo lectura.
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const T = Deno.env.get("APIFY_TOKEN");
const API = "https://api.apify.com/v2";
const get = (p: string) => fetch(`${API}${p}${p.includes("?") ? "&" : "?"}token=${T}`).then((r) => r.json()).catch((e) => ({ error: String(e) }));
Deno.serve(async (req) => {
  const body = await req.json().catch(() => ({}));
  const { data: sec } = await db.from("app_secrets").select("value").eq("name", "mcp_token").maybeSingle();
  if (!sec || body.token !== sec.value) return new Response("Not found", { status: 404 });
  const limits = await get("/users/me/limits");
  const monthly = await get("/users/me/usage/monthly");
  const list = await get("/actor-runs?desc=1&limit=100");
  const runs = [];
  for (const r of list?.data?.items ?? []) {
    const d = (await get(`/actor-runs/${r.id}`))?.data ?? {};
    runs.push({
      id: d.id, actId: d.actId, status: d.status, startedAt: d.startedAt, finishedAt: d.finishedAt,
      usageTotalUsd: d.usageTotalUsd, usageUsd: d.usageUsd, chargedEventCounts: d.chargedEventCounts,
      pricingInfo: d.pricingInfo, stats: { computeUnits: d.stats?.computeUnits, runTimeSecs: d.stats?.runTimeSecs },
      options: d.options, itemCount: (await get(`/datasets/${d.defaultDatasetId}`))?.data?.itemCount,
    });
  }
  return Response.json({ limits: limits?.data ?? limits, monthly: monthly?.data ?? monthly, runs });
});
