# Registro visitatori Exteta

App web per la reception di Brenna. Usa account locali e un registro D1 condiviso. Il codebase richiede Node.js 24 e si compila con `node build.mjs` senza dipendenze.

## Account

Il login locale protegge le API del registro e le informative. I quattro nomi utente sono `Agnese`, `Paolo`, `Michele` e `iPad`, senza distinzione tra maiuscole e minuscole. Configurare la password comune come segreto runtime `LOGIN_PASSWORD`. Cambiare il segreto invalida le sessioni aperte. Tutti gli account possono registrare ingressi e uscite, consultare il registro ed eliminare accessi dopo conferma. Agnese, Paolo e Michele possono aprire i dettagli che includono firma e presa visione.

## Avvio sulla rete privata

Eseguire `node build.mjs` e poi `node lan.mjs` sul server della reception con queste variabili d’ambiente:

- `LOGIN_PASSWORD` con la password configurata per i quattro account.
- `REGISTER_BIND` con l’indirizzo IPv4 privato del server. Il valore predefinito è `127.0.0.1`.
- `REGISTER_ORIGIN` con l’URL HTTPS che verrà aperto sull’iPad, comprensivo della porta se diversa da 443.
- `REGISTER_TLS_CERT` e `REGISTER_TLS_KEY` con i percorsi della catena PEM e della chiave privata. Il certificato deve coprire il nome o l’indirizzo usato nell’URL ed essere riconosciuto dall’iPad.

Il server applica le migrazioni e salva il registro in `data/registro.sqlite`. L’istanza di rete privata usa il proprio archivio, separato da quello di Sites.

## Informative

Creare la cartella `notices` con i due PDF e il file `notices/config.json`. Per ciascuna lingua, l’ultima voce dell’elenco è quella attiva.

```json
{
  "it": [{"file": "informativa-it-v1.pdf", "consent": "TESTO APPROVATO IN ITALIANO"}],
  "en": [{"file": "informativa-en-v1.pdf", "consent": "TESTO APPROVATO IN INGLESE"}]
}
```

Sostituire i segnaposto con il testo approvato del flag. Gli ingressi si abilitano quando entrambe le versioni sono disponibili. Ogni visita conserva testo del flag, data e ora, lingua e impronta SHA-256 del PDF. Quando si aggiorna un’informativa, mantenere la voce precedente e il relativo file per consentirne la consultazione dal registro.
