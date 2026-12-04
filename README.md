<p align="center"><img src="site/img/logo.png" width="96" height="96" alt=""></p>

<h1 align="center">RespawnedLearn</h1>

<p align="center">Lernen mit deinen eigenen Skripten. Kostenlos, offen, ohne Konto, für Windows und Android.<br>
<a href="https://respawnedguy.github.io/RespawnedLearn/"><b>Startseite</b></a> ·
<a href="https://github.com/RespawnedGuy/RespawnedLearn/releases/latest"><b>Laden</b></a> ·
<a href="docs/installieren.md">Anleitung</a></p>

![Skript mit Markierung links, Notizbuch mit Handschrift rechts](site/img/skript-buch-pc.jpg)

PDF öffnen, markieren, im Notizbuch daneben mitschreiben. Aus jeder Markierung wird eine Lernkarte, ein Baustein oder
ein Eintrag im Tafelwerk, und die App plant, wann du was wiederholst.

- **Sammeln:** Skript und Notizbuch nebeneinander, Stift mit Lineaturen, Bilder und Textfelder. Markiert wird im Skript
  und im Buch gleich, ein ✦ führt zurück an die Stelle im Skript.
- **Lernen:** Lernkarten mit Formeln und Handschrift, Wiederholung nach FSRS, eigene Antwort neben der Lösung.
  Der Lernplan rechnet aus ECTS, Termin und deinem Tempo Pakete von 25 Minuten, ohne KI ([docs/lernplan.md](docs/lernplan.md)).
- **Nutzen:** Bausteine und Tafelwerk mit Suche, Seiten anpinnen, Pomodoro und still gemessene Lernzeit.

## Deine Daten

- **Lokal:** Alles liegt als Markdown, JSON und SVG in einem Ordner deiner Wahl. Kein Konto, kein Server, keine Kennung.
- **Mehrere Geräte:** Gleiche den Ordner mit einem Sync-Programm deiner Wahl ab, etwa [Syncthing](https://syncthing.net),
  Nextcloud, Dropbox, OneDrive oder Google Drive. Die App erkennt deren Konfliktkopien und lässt dich entscheiden
  ([docs/sync.md](docs/sync.md)).
- **KI nur, wenn du willst:** mit eigenem Zugang bei Anthropic, OpenAI, Gemini, Perplexity oder einem lokalen Ollama
  ([docs/ki-anbieter.md](docs/ki-anbieter.md)). Ohne KI läuft alles andere.
- **Updates:** Die App fragt beim Start nach einer neuen Version, abschaltbar ([docs/aktualisieren.md](docs/aktualisieren.md)).

## Installieren

Windows-Installer und Android-APK stehen unter [Releases](https://github.com/RespawnedGuy/RespawnedLearn/releases/latest),
mit Prüfsummen. Was bei den Warnungen von Windows, Browser und Android zu tun ist, steht in
[docs/installieren.md](docs/installieren.md), wie die Pakete signiert werden in [docs/signieren.md](docs/signieren.md).
Zugang vom iPhone oder iPad über einen eigenen Rechner: [docs/netz.md](docs/netz.md).

## Entwickeln

Voraussetzungen: Node 22, Rust (stable), für Android das Android-SDK mit NDK (siehe `.github/workflows/build.yml`).

```
npm ci
npm run check          # Tests und Build der Oberfläche
npm run tauri dev      # App am Rechner starten
(cd app/src-tauri && cargo test)   # Tests des Datenordners
```

Aufbau: `app/` (Oberfläche, React), `app/src-tauri/` (Tauri: Datenordner lesen, schreiben, beobachten),
`packages/kern/` (reine Logik ohne Browser), `packages/oberflaeche/` (Editor, PDF, Tinte, gemeinsame Bausteine),
`vertrag/` (Datenvertrag des Ordners), `site/` (Startseite, veröffentlicht über `.github/workflows/seite.yml`,
Bilder aus `tools/seite/bilder.mjs`).

Hervorgegangen aus dem Lernteil von RespawnedNotes; die Git-Historie dieser Dateien ist übernommen.

## Lizenz

[GNU Affero General Public License 3.0](LICENSE). Veränderte Fassungen müssen unter derselben Lizenz offen bleiben.
