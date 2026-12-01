import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanKey, costOf, fetchHttpAds, findAds, findCursor, pickProvider, type Provider } from "./providers.ts";

const apify: Provider = {
  key: "apify", name: "Apify", kind: "apify", priority: 10, enabled: true, secret_name: "APIFY_TOKEN",
  unit: "usd", free_per_cycle: 5, min_remaining: 0.3, cost_per_ad: 0.0058, config: { actor: "x" },
};
const scrappa: Provider = {
  key: "scrappa", name: "Scrappa", kind: "http", priority: 30, enabled: true, secret_name: "SCRAPPA_API_KEY",
  unit: "calls", free_per_cycle: 500, min_remaining: 5, cost_per_ad: null, config: { url: "https://x.test/ads", ads_per_call: 10 },
};

test("elige Apify si le alcanza el cupo", () => {
  const r = pickProvider([scrappa, apify], { apify: 2, scrappa: 500 }, () => true, 60);
  assert.equal(r.provider?.key, "apify");
});

test("pasa al siguiente cuando a Apify le quedan 30 centavos", () => {
  const r = pickProvider([apify, scrappa], { apify: 0.3, scrappa: 500 }, () => true, 60);
  assert.equal(r.provider?.key, "scrappa");
  assert.equal(r.checked[0].reason, "no le alcanza el cupo del mes");
});

test("no usa un proveedor sin clave ni uno sin probar", () => {
  const r = pickProvider([apify, { ...scrappa, enabled: false }], { apify: 5 }, (s) => s !== "APIFY_TOKEN", 60);
  assert.equal(r.provider, null);
  assert.deepEqual(r.checked.map((c) => c.reason), ["falta cargar la clave", "todavía no está probado"]);
});

test("costo en la unidad de cada proveedor", () => {
  assert.equal(costOf(apify, 100).toFixed(2), "0.58");
  assert.equal(costOf(scrappa, 25), 3);
});

test("encuentra los anuncios y el cursor en cualquier forma de respuesta", () => {
  const json = { data: { searchResults: [{ ad_archive_id: "1", snapshot: {} }, { ad_archive_id: "2" }], meta: { next_cursor: "abc" } } };
  assert.equal(findAds(json).length, 2);
  assert.equal(findCursor(json), "abc");
  assert.equal(findAds({ results: [{ collated_results: [{ adArchiveID: "9" }, { adArchiveID: "10" }] }] }).length, 2);
});

test("pagina hasta juntar los anuncios pedidos", async () => {
  let calls = 0;
  const fake = (async (url: string, init: RequestInit) => {
    calls++;
    assert.equal((init.headers as Record<string, string>)["x-api-key"], "clave");
    const u = new URL(url);
    assert.equal(u.searchParams.get("query"), "zapatos");
    const page = Array.from({ length: 10 }, (_, i) => ({ ad_archive_id: `${calls}-${i}` }));
    return new Response(JSON.stringify({ searchResults: page, cursor: calls < 5 ? `c${calls}` : null }));
  }) as typeof fetch;
  const r = await fetchHttpAds(
    { url: "https://x.test/ads", auth_header: "x-api-key", params: { query: "{q}", country: "{country}" }, cursor_param: "cursor" },
    "clave",
    { q: "zapatos", country: "AR", media: "all" },
    25,
    { fetchFn: fake },
  );
  assert.equal(r.ads.length, 25);
  assert.equal(r.calls, 3);
});

test("saca la clave aunque hayan pegado el ejemplo curl entero", () => {
  const pasted = 'curl -X GET "https://api.socialapis.io/facebook/pages/details?link=https%3A%2F%2Ffacebook.com%2Fmeta" \\\n  -H "x-api-token: abc123def456abc123def456abc123de"';
  assert.equal(cleanKey(pasted, "x-api-token"), "abc123def456abc123def456abc123de");
  assert.equal(cleanKey("  abc123def456  "), "abc123def456");
  assert.equal(cleanKey('"abc123def456"'), "abc123def456");
});

test("junta los anuncios cuando vienen en grupos de a uno", () => {
  const json = { data: { results: [[{ ad_archive_id: "1" }], [{ ad_archive_id: "2" }, { ad_archive_id: "3" }]], end_cursor: "x" } };
  assert.equal(findAds(json).length, 3);
});

test("entiende el formato plano (links sueltos) de Parse", async () => {
  const { normalizeAd } = await import("./normalize.ts");
  const ad = normalizeAd({
    ad_archive_id: "7", page_name: "Marca", body_text: "Hola", title: "Marca", display_format: "VIDEO", start_date: 1792047600,
    images: ["https://x.test/p.jpg"], videos: ["https://x.test/v.mp4"], publisher_platforms: ["FACEBOOK"],
  }, "AR")!;
  assert.equal(ad.body, "Hola");
  assert.deepEqual(ad.media, [{ type: "video", url: "https://x.test/v.mp4", thumb: "https://x.test/p.jpg" }]);
  assert.equal(ad.format, "video");
  assert.equal(ad.is_catalog, false);
  const img = normalizeAd({ ad_archive_id: "8", display_format: "IMAGE", images: ["https://x.test/a.jpg"], videos: [] })!;
  assert.deepEqual(img.media, [{ type: "image", url: "https://x.test/a.jpg" }]);
});
