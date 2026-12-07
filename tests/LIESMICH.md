# Automatische Prüfungen

`node tests/pruefen.js` öffnet die App in einem unsichtbaren Browser (Handy-Größe)
und spielt typische Abläufe durch: Start, alle Seiten, Spielen, ein Gespräch,
„Kurz davor“, Stopp, Altersprüfung, Sprachbefehle, FapTap-Balken, dazu
Sicherheitsregeln (keine Schlüssel, keine E-Mail-Adresse, kein fremder Server beim Start).

- Fremde Dienste werden nie erreicht. Venice wird durch eine Attrappe ersetzt,
  die feste Sätze zurückgibt; es wird kein Guthaben verbraucht.
- `node tests/pruefen.js live` führt nur Prüfungen aus, deren Name „live“ enthält.
- Auf GitHub laufen die Prüfungen nach jedem Hochladen automatisch
  (Reiter „Actions“, Datei `.github/workflows/pruefen.yml`).

Voraussetzung lokal: Node.js und Playwright
(`npm install --no-save playwright && npx playwright install chromium`).

## Aufbau der App (seit 4.78)

- `index.html` – Seitengerüst, PIN-Sperre (steht absichtlich direkt hier) und die Liste der Programmteile.
- `css/app.css` – die Gestaltung.
- `js/01-grundlagen.js` … `js/19-start.js` – das Programm, nach Themen. Die Dateien laufen in dieser Reihenfolge.
  Was erst laufen darf, wenn alles geladen ist, gehört nach `js/19-start.js`.
- Eine neue Datei in `js/` muss auch in `index.html` und in der Liste in `sw.js` stehen – die Prüfung „Aufteilung“ meldet es sonst.
