import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error reines Node-Skript ohne Typen
import { ausLatest, baue, fuelle, pruefe } from '../seite/bauen.mjs'

const latest = JSON.parse(fs.readFileSync('testdaten/latest.json', 'utf8'))
const html = fs.readFileSync('site/index.html', 'utf8')
const gibt = (f: string) => fs.existsSync(path.join('site', f))

describe('Startseite: Werte aus latest.json', () => {
  it('liest Version, Installer und APK aus derselben Tabelle wie App und neueste.mjs', () => {
    expect(ausLatest(latest)).toEqual({
      version: '9.9.9',
      exe: 'https://github.com/RespawnedGuy/RespawnedLearn/releases/download/v9.9.9/RespawnedLearn_9.9.9_x64-setup.exe',
      apk: 'https://github.com/RespawnedGuy/RespawnedLearn/releases/download/v9.9.9/RespawnedLearn_9.9.9_arm64.apk'
    })
  })
  it('lehnt Adressen ab, die nicht zur Version oder zum Repo gehören', () => {
    const fremd = structuredClone(latest)
    fremd.platforms['android-aarch64'].url = 'https://example.com/RespawnedLearn.apk'
    expect(() => ausLatest(fremd)).toThrow(/Android/)
    const alt = structuredClone(latest)
    alt.version = '9.9.10'
    expect(() => ausLatest(alt)).toThrow(/Windows/)
    expect(() => ausLatest({ platforms: {} })).toThrow(/Version/)
  })
  it('meldet unbekannte Platzhalter statt sie stehen zu lassen', () => {
    expect(fuelle('{{version}}/{{exe}}', { version: '1.2.3', exe: 'x' })).toBe('1.2.3/x')
    expect(() => fuelle('{{preis}}', { version: '1' })).toThrow(/preis/)
  })
})

describe('Startseite: die Seite selbst', () => {
  const fertig = fuelle(html, ausLatest(latest))
  it('besteht die Prüfung: keine fremden Ressourcen, Bilder vollständig, Dateien und Anker vorhanden', () => {
    expect(pruefe(fertig, gibt)).toEqual([])
  })
  it('enthält vor dem Bau nur Platzhalter, keine fest eingetragene Version', () => {
    expect(html).toMatch(/\{\{exe\}\}/)
    expect(html).toMatch(/\{\{apk\}\}/)
    expect(html).not.toMatch(/RespawnedLearn_\d+\.\d+\.\d+_/)
  })
  it('findet die typischen Fehler', () => {
    const kaputt = '<link rel="stylesheet" href="https://fonts.googleapis.com/x"><img src="img/fehlt.png">' +
      '<a href="#nirgends">x</a><a href="https://example.com">y</a><script></script>{{exe}}'
    const funde = pruefe(kaputt, gibt).join('\n')
    for (const f of ['fremde Ressource', 'Bild ohne alt', 'Bild ohne Breite', 'Datei fehlt', 'Anker fehlt', 'nicht erlaubtes Ziel', 'Skript', 'Platzhalter'])
      expect(funde).toContain(f)
  })
  it('baut in einen Ordner und lässt site/ unverändert', () => {
    const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'seite-'))
    baue(path.resolve('site'), JSON.stringify(latest), ziel)
    const aus = fs.readFileSync(path.join(ziel, 'index.html'), 'utf8')
    expect(aus).toContain('RespawnedLearn_9.9.9_arm64.apk')
    expect(fs.existsSync(path.join(ziel, 'img/vorschau.jpg'))).toBe(true)
    expect(fs.readFileSync('site/index.html', 'utf8')).toBe(html)
    fs.rmSync(ziel, { recursive: true, force: true })
  })
})
