-- El disparador de cada minuto cortaba la conexión a los 5 s y frenaba el arranque de búsquedas por API (se gastaban consultas sin guardar nada).
select cron.alter_job((select jobid from cron.job where jobname = 'radar-tick'), command := $c$ select net.http_post(
       url := 'https://oblvkgmhybxkehnfnvvk.supabase.co/functions/v1/search-worker',
       body := '{"action":"tick"}'::jsonb,
       headers := '{"content-type":"application/json"}'::jsonb,
       timeout_milliseconds := 140000
     ) $c$);
