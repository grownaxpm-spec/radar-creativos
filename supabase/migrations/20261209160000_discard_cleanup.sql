-- Descartar un anuncio "para todos" borra también sus archivos (los descartes hechos desde esta fecha).
alter table ads add column if not exists files_deleted_at timestamptz;
insert into settings (key, value) values ('discard_cleanup_since', to_jsonb(now()::text)) on conflict (key) do nothing;

create or replace function discard_cleanup_candidates()
returns table (id uuid, ad_archive_id text)
language sql security definer set search_path = public as $$
  select a.id, a.ad_archive_id
  from ads a
  join discards d on d.ad_id = a.id and d.client_id is null
  where d.created_at >= (select (value #>> '{}')::timestamptz from settings where key = 'discard_cleanup_since')
    and a.files_deleted_at is null
    and a.source is distinct from 'propio'
    and a.platform = 'meta'
    and not exists (select 1 from pedido_items i where i.ad_id = a.id)
    and not exists (select 1 from pedidos p where a.id = any (p.hook_ad_ids))
    and not exists (select 1 from saves s where s.ad_id = a.id)
    and not exists (select 1 from ad_groups g where a.id = any (g.ad_ids) or a.id = any (g.hook_ids))
    and not exists (select 1 from reference_sets r where a.id = any (r.ad_ids))
  limit 25;
$$;
revoke all on function discard_cleanup_candidates() from public, anon, authenticated;
grant execute on function discard_cleanup_candidates() to service_role;
