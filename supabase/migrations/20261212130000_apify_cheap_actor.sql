-- Apify pasa a un scraper barato con el mismo formato que Meta: USD 0,75 cada 1000 anuncios (antes 5,80).
update scrape_providers
set config = config || '{"actor":"curious_coder/facebook-ads-library-scraper"}'::jsonb, cost_per_ad = 0.00075
where key = 'apify';
