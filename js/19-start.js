// Dinge, die erst laufen dürfen, wenn ALLE Programmteile geladen sind.
// (Früher war alles ein Skript - da war das automatisch so.)

// aus 06-figuren.js
setTimeout(migrateUserStyleToMe, 0);

// aus 08-gedaechtnis-geschichte.js
els.storyCastMode.onchange = updateStoryCastHint;
updateStoryCastHint();

// Zum Schluss: zurückgehaltene zeitversetzte Aufgaben freigeben (siehe Ladeschutz in 01-grundlagen.js)
window.__appRelease();
