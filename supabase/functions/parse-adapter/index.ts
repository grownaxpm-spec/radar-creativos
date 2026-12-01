// Adaptador de Parse.bot: pide la búsqueda a Parse y devuelve los anuncios con la forma de la Biblioteca de Meta
// (snapshot, videos, images) que entiende el buscador. Solo responde si llega la misma clave que está guardada.
const URL_PARSE = "https://api.parse.bot/scraper/3b1ed86a-e220-406c-be18-847662dd0b72/search_ads";

Deno.serve(async (req) => {
  const key = (Deno.env.get("PARSEBOT_API_KEY") ?? "").trim();
  if (!key || req.headers.get("x-api-key") !== key) return new Response("Not found", { status: 404 });
  const res = await fetch(`${URL_PARSE}${new URL(req.url).search}`, { headers: { "X-API-Key": key, accept: "application/json" } });
  if (!res.ok) return new Response((await res.text()).slice(0, 300), { status: res.status });
  const json = await res.json().catch(() => ({}));
  const ads = (json?.data?.ads ?? []).map((a: Record<string, any>) => {
    const images: string[] = (a.images ?? []).filter((x: unknown) => typeof x === "string");
    const videos: string[] = (a.videos ?? []).filter((x: unknown) => typeof x === "string");
    return {
      ad_archive_id: a.ad_archive_id,
      page_name: a.page_name,
      is_active: a.is_active,
      start_date: a.start_date,
      end_date: a.end_date,
      publisher_platform: a.publisher_platforms ?? [],
      snapshot: {
        body: { text: a.body_text ?? null },
        title: a.title ?? null,
        cta_text: a.cta_text ?? null,
        link_url: a.link_url ?? null,
        display_format: a.display_format ?? null,
        page_profile_uri: a.page_profile_uri ?? null,
        videos: videos.map((v, i) => ({ video_hd_url: v, video_preview_image_url: images[i] ?? images[0] ?? null })),
        images: videos.length ? [] : images.map((u) => ({ original_image_url: u })),
      },
    };
  });
  return Response.json({ ads, total_count: json?.data?.total_count ?? null });
});
