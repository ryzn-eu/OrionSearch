# Orion!

Motore di metaricerca Horizon con interfaccia italiana, filtri per fonte, preferiti locali e feed RSS. Il doodle invernale e il banner portano al Santa Tracker su wd-globalhorizon.com.

## Server completo

Con Docker Compose e OpenSSL, dalla radice del progetto al primo avvio:

```sh
test -f .env || echo "SEARXNG_SECRET=$(openssl rand -hex 32)" > .env
docker compose up -d --build
```

Aprire http://localhost:8177 dopo l'avvio di SearXNG. Prima dell'esposizione pubblica servono HTTPS e limiti di frequenza sul reverse proxy. Il servizio meta deve restare interno. Non pubblicare .env.

La ricerca invia la query alle fonti selezionate. Gli indici possono rifiutare richieste o cambiare formato. Il filtro Onion usa l'indice web pubblico Ahmia solo su richiesta, senza anonimato. Nessun collegamento diretto a servizi nascosti. I link si copiano per Tor Browser. Mi sento fortunato apre il primo risultato HTTPS ordinario. La pagina iniziale rilegge i feed ogni dieci minuti su richiesta.

## GitHub Pages

Usare main, radice. Il sito statico cerca su Wikipedia, Open Library e nei titoli locali. Offre collegamenti esterni per gli altri motori. Per aggiornare la selezione di titoli eseguire python export.py con le dipendenze in requirements.txt e pubblicare news.json. Le immagini statiche vengono caricate dagli editori. Il server completo richiede un hosting per container.

Test con python -m unittest dopo aver installato le dipendenze.
