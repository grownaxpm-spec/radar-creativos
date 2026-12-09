// Libera espacio: borra los archivos (video, imagen, portada) de los anuncios que se descartaron "para todos"
// desde que se activó esta limpieza. Nunca toca un anuncio que esté en un pedido, favorito o grupo, ni los propios del cliente.
// Lo llama pg_cron cada 10 minutos con el token del conector.
import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  const body = await req.json().catch(() => ({}));
  const { data: sec } = await db.from("app_secrets").select("value").eq("name", "mcp_token").maybeSingle();
  if (!sec || body.token !== sec.value) return new Response("Not found", { status: 404 });
  const { data: ads, error } = await db.rpc("discard_cleanup_candidates");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  let files = 0;
  const done: string[] = [];
  for (const ad of (ads ?? []) as { id: string; ad_archive_id: string }[]) {
    const dir = `meta/${ad.ad_archive_id}`;
    const { data: list, error: le } = await db.storage.from("media").list(dir, { limit: 100 });
    if (le) continue;
    const paths = (list ?? []).map((f) => `${dir}/${f.name}`);
    if (paths.length) {
      const { error: re } = await db.storage.from("media").remove(paths);
      if (re) continue;
      files += paths.length;
    }
    await db.from("ads").update({ media: [], files_deleted_at: new Date().toISOString() }).eq("id", ad.id);
    done.push(ad.id);
  }
  return Response.json({ ok: true, anuncios: done.length, archivos: files });
});
