-- Parse.bot rinde más por consulta (20-30 anuncios, casi todos de la marca buscada, y filtra por video): va antes que Social APIs.
update scrape_providers set priority = 30 where key = 'parsebot';
