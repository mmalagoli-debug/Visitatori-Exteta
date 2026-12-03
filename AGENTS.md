# Registro visitatori Exteta

Questo checkout è il sorgente principale del registro e la copia aperta in GitHub Desktop. Il repository GitHub `mmalagoli-debug/Visitatori-Exteta` è pubblico.

Per ogni modifica da pubblicare:

1. Verifica eventuali aggiornamenti remoti e preserva le modifiche locali dell’utente. Implementa e verifica la modifica qui. Esegui `node build.mjs`.
2. Esegui il commit dei file di codice interessati e il push su `origin/main`. Se Git da terminale richiede credenziali, usa **Push origin** in GitHub Desktop con l’account già collegato. Verifica che il commit remoto coincida con quello locale.
3. Per aggiornare il sito esistente su Sites, leggi la sua identità da `.sites-local/hosting.json`. Apri il suo repository con il flusso Sites in una cartella temporanea distinta dal checkout pubblico. Esegui `node prepara-sites.mjs <cartella Sites> <SHA GitHub>`, poi compila, confeziona e pubblica con i tool Sites. Verifica il risultato online.

I PDF, le loro anteprime e la configurazione di produzione sono file locali ignorati da Git. Tieni credenziali, firme e dati dei visitatori fuori dal repository GitHub. Sites conserva il proprio archivio operativo tramite il binding D1.
