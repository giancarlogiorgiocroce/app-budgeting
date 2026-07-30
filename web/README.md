# Budget Ape Web

Web app statica e locale per il ciclo mensile di budgeting.

## Principi

- nessun account, backend o database;
- dati finanziari conservati soltanto in `sessionStorage`;
- piano, entrate e gestione delle spese riuniti nella stessa vista mensile;
- importi interni espressi in centesimi interi;
- esportazione Excel per la consultazione;
- backup JSON versionato per riprendere una sessione;
- deploy statico su GitHub Pages.

## Sviluppo

```sh
npm install
npm run dev
```

## Verifica

```sh
npm test
npm run build
```

La configurazione Vite usa `/app-budgeting/` come base per la URL GitHub Pages.
