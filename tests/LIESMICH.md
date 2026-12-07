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
