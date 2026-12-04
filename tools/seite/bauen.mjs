// Baut die Startseite für GitHub Pages: kopiert site/ in einen Ausgabeordner und setzt Version und Download-Links
// aus latest.json des neuesten Releases ein (dieselbe Datei, aus der die App ihre Updates liest, docs/aktualisieren.md).
// Danach prüft es die fertige Seite: nur erlaubte Adressen, jedes Bild mit alt, Breite und Höhe, jede eigene Datei
// und jeder Anker vorhanden. Ein Fund bricht den Bau ab, damit nie eine kaputte Seite veröffentlicht wird.
//
// Aufruf: node tools/seite/bauen.mjs <latest.json> <ausgabe>
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = 'https://github.com/RespawnedGuy/RespawnedLearn'
// Erlaubt sind nur Links (nicht Ressourcen) auf das Repo, GitHubs Datenschutzerklärung und die eigene Adresse.
const ERLAUBT = [REPO + '/', REPO + '"', 'https://docs.github.com/de/site-policy/', 'https://respawnedguy.github.io/RespawnedLearn/']

/** Version und Download-Adressen aus latest.json; wirft, wenn etwas fehlt oder nicht zu diesem Repo gehört. */
export function ausLatest(latest) {
  const version = latest?.version
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('latest.json: Version fehlt oder ist ungültig')
  const p = latest.platforms ?? {}
  const exe = (p['windows-x86_64-nsis'] ?? p['windows-x86_64'])?.url
  const apk = p['android-aarch64']?.url
  const basis = `${REPO}/releases/download/v${version}/`
  for (const [name, url, endung] of [['Windows', exe, '.exe'], ['Android', apk, '.apk']]) {
    if (typeof url !== 'string' || !url.startsWith(basis) || !url.endsWith(endung) || /["'<>\s]/.test(url))
      throw new Error(`latest.json: ${name}-Adresse fehlt oder zeigt nicht auf ${basis}…${endung}`)
  }
  return { version, exe, apk }
}

/** Setzt {{version}}, {{exe}} und {{apk}} ein; ein unbekannter oder übrig gebliebener Platzhalter ist ein Fehler. */
export function fuelle(html, werte) {
  const aus = html.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in werte)) throw new Error(`unbekannter Platzhalter {{${k}}}`)
    return werte[k]
  })
  return aus
}

/** Prüft die fertige Seite. `gibt(datei)` sagt, ob eine eigene Datei existiert. Liefert die Funde als Text. */
export function pruefe(html, gibt) {
  const funde = []
  if (/\{\{\w+\}\}/.test(html)) funde.push('Platzhalter nicht ersetzt')
  // Ressourcen von außen: src, srcset, <link href> außer canonical, url() in CSS
  for (const m of html.matchAll(/\s(?:src|srcset)="([^"]+)"/g)) if (/^(https?:)?\/\//.test(m[1])) funde.push(`fremde Ressource: ${m[1]}`)
  for (const m of html.matchAll(/<link\b[^>]*>/g)) {
    const href = m[0].match(/href="([^"]+)"/)?.[1] ?? ''
    if (/^(https?:)?\/\//.test(href) && !/rel="canonical"/.test(m[0])) funde.push(`fremde Ressource: ${href}`)
  }
  for (const m of html.matchAll(/url\(([^)]+)\)/g)) if (/\/\//.test(m[1])) funde.push(`fremde Ressource in CSS: ${m[1]}`)
  if (/<script\b/i.test(html)) funde.push('Skript in der Seite')
  // Links nach außen nur auf erlaubte Ziele
  for (const m of html.matchAll(/\shref="(https?:[^"]+)"/g)) {
    if (!ERLAUBT.some((e) => (m[1] + '"').startsWith(e))) funde.push(`Link auf nicht erlaubtes Ziel: ${m[1]}`)
  }
  for (const m of html.matchAll(/\scontent="(https?:[^"]+)"/g)) {
    if (!m[1].startsWith('https://respawnedguy.github.io/RespawnedLearn/')) funde.push(`Meta-Adresse außerhalb der Seite: ${m[1]}`)
  }
  // Bilder: alt, Breite, Höhe, eigene Datei vorhanden
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0], src = tag.match(/src="([^"]+)"/)?.[1]
    if (!/\salt="/.test(tag)) funde.push(`Bild ohne alt: ${src}`)
    if (!/\swidth="\d+"/.test(tag) || !/\sheight="\d+"/.test(tag)) funde.push(`Bild ohne Breite oder Höhe: ${src}`)
  }
  for (const m of html.matchAll(/\s(?:src|href)="([^"#:]+)"/g)) if (!gibt(m[1])) funde.push(`Datei fehlt: ${m[1]}`)
  for (const m of html.matchAll(/\ssrcset="([^"]+)"/g))
    for (const teil of m[1].split(',')) { const f = teil.trim().split(/\s+/)[0]; if (!/^(https?:)?\/\//.test(f) && !gibt(f)) funde.push(`Datei fehlt: ${f}`) }
  // Anker
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))
  for (const m of html.matchAll(/\shref="#([^"]*)"/g)) if (!ids.has(m[1])) funde.push(`Anker fehlt: #${m[1]}`)
  return funde
}

export function baue(quelle, latestText, ziel) {
  const werte = ausLatest(JSON.parse(latestText))
  rmSync(ziel, { recursive: true, force: true })
  mkdirSync(ziel, { recursive: true })
  cpSync(quelle, ziel, { recursive: true })
  const html = fuelle(readFileSync(path.join(quelle, 'index.html'), 'utf8'), werte)
  const funde = pruefe(html, (f) => existsSync(path.join(ziel, f)))
  if (funde.length) throw new Error('Seite fehlerhaft:\n  ' + funde.join('\n  '))
  writeFileSync(path.join(ziel, 'index.html'), html)
  return werte
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [latest, ziel] = process.argv.slice(2)
  if (!latest || !ziel) { console.error('Aufruf: node tools/seite/bauen.mjs <latest.json> <ausgabe>'); process.exit(2) }
  const quelle = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site')
  const w = baue(quelle, readFileSync(latest, 'utf8'), path.resolve(ziel))
  console.log(`Startseite gebaut: Version ${w.version}\n  ${w.exe}\n  ${w.apk}`)
}
