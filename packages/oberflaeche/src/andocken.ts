// Menüs nach dem Markieren am Daumenmenü (Nils 2026-12-17): Sie hängen nicht mehr an der Stelle auf der Seite, wo sie
// beim Scrollen und beim Aufgehen der Tastatur wegrutschten, sondern fest an der Leiste. Am Handy über der
// Funktionsleiste (bei offener Tastatur über der Tastatur), am PC an der Werkzeugpille, im Fenster einer angepinnten
// Seite an dessen unterem Rand. Hier nur die Rechnung; das Einhängen macht app/src/AndockMenue.tsx.
import { rueckung } from './tastatur'

/** Rechteck in Pixeln gegenüber dem Fenster (wie getBoundingClientRect) */
export interface Kasten {
  oben: number
  unten: number
  links: number
  rechts: number
}

/**
 * Wo das Menü am Anker sitzt: `ueber` der Funktionsleiste (Handy), `unter` der Pille oben (PC), `rechts` neben der
 * Pille am linken Rand, `links` neben der Pille am rechten Rand, `innen-unten` am unteren Rand eines Fensters.
 */
export type AndockArt = 'ueber' | 'unter' | 'rechts' | 'links' | 'innen-unten'

/** Abstand zu Anker und Rand */
export const ANDOCK_RAND = 8
/** Breite am PC und im Fenster; am Handy höchstens so breit, damit das Menü nicht zerläuft */
export const ANDOCK_BREITE = 300
export const ANDOCK_BREITE_HANDY = 480

/** Welche Art gilt: im Fenster einer angepinnten Seite dessen Rand, am Handy über der Leiste, am PC je nach Lage der Pille */
export function andockArt(breite: number, leiste: string | undefined, imFenster: boolean): AndockArt {
  if (imFenster) return 'innen-unten'
  if (breite <= 720) return 'ueber'
  if (leiste === 'links') return 'rechts'
  if (leiste === 'rechts') return 'links'
  return 'unter'
}

/** Lage für `position: fixed`: entweder `oben` (top) oder `unten` (bottom, Abstand zum unteren Fensterrand) */
export interface AndockLage {
  links: number
  breite: number
  oben: number | null
  unten: number | null
  maxHoehe: number
  /** sitzt ohne Anker am unteren Rand des Sichtbaren: dort braucht es noch den Abstand zur Gestenleiste (CSS) */
  amRand: boolean
}

const zwischen = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max))

/**
 * Lage des Menüs am Anker. `anker` fehlt, wenn die Leiste gerade nicht zu sehen ist (am Handy blendet sie sich beim
 * Eintippen der Frage aus): dann sitzt es am unteren Rand des sichtbaren Teils, also über der Tastatur. `sicht` ist
 * der Teil des Fensters, den die Tastatur frei lässt; `fensterHoehe` die Höhe, auf die sich `bottom` bezieht
 * (window.innerHeight, die Tastatur verkleinert sie nicht).
 */
export function andockLage(art: AndockArt, anker: Kasten | null, sicht: Kasten, fensterHoehe: number, rand = ANDOCK_RAND): AndockLage {
  const sichtB = sicht.rechts - sicht.links
  if (art === 'ueber' || !anker) {
    const breite = Math.max(0, Math.min(ANDOCK_BREITE_HANDY, sichtB - 2 * rand))
    const y = anker ? Math.min(anker.oben, sicht.unten) : sicht.unten
    return { links: sicht.links + (sichtB - breite) / 2, breite, oben: null, unten: fensterHoehe - y + rand, maxHoehe: Math.max(0, y - sicht.oben - 2 * rand), amRand: !anker }
  }
  if (art === 'innen-unten') {
    // am Handy ist das Fenster ein Blatt über die ganze Breite: dann so breit wie über der Funktionsleiste
    const breite = Math.max(0, Math.min(sichtB <= 720 ? ANDOCK_BREITE_HANDY : ANDOCK_BREITE, anker.rechts - anker.links - 2 * rand, sichtB - 2 * rand))
    const y = Math.min(anker.unten, sicht.unten)
    const links = zwischen(anker.links + (anker.rechts - anker.links - breite) / 2, sicht.links + rand, sicht.rechts - rand - breite)
    return { links, breite, oben: null, unten: fensterHoehe - y + rand, maxHoehe: Math.max(0, y - Math.max(anker.oben, sicht.oben) - 2 * rand), amRand: false }
  }
  const breite = Math.max(0, Math.min(ANDOCK_BREITE, sichtB - 2 * rand))
  const linksMax = sicht.rechts - rand - breite
  if (art === 'unter') {
    const oben = anker.unten + rand
    const links = zwischen((anker.links + anker.rechts) / 2 - breite / 2, sicht.links + rand, linksMax)
    return { links, breite, oben, unten: null, maxHoehe: Math.max(0, sicht.unten - oben - rand), amRand: false }
  }
  // neben der senkrechten Pille, oben bündig mit ihr
  const oben = Math.max(sicht.oben + rand, anker.oben)
  const links = art === 'rechts' ? Math.min(anker.rechts + rand, linksMax) : Math.max(sicht.links + rand, anker.links - rand - breite)
  return { links, breite, oben, unten: null, maxHoehe: Math.max(0, sicht.unten - oben - rand), amRand: false }
}

const ueberlappt = (a: Kasten, b: Kasten) => a.links < b.rechts && b.links < a.rechts && a.oben < b.unten && b.oben < a.unten

/**
 * Wie weit der Inhalt rücken muss, damit die markierte Stelle nicht hinter dem angedockten Menü liegt (positiv = nach
 * oben rücken, wie `rueckung`). Liegt sie frei im Bild, rückt nichts; liegt sie hinter dem Menü oder außerhalb des
 * Bildes (die Tastatur ging auf), gilt sie als verdeckt. Sonst kommt sie über oder unter das Menü: wo sie ganz
 * hineinpasst, auf dem kürzeren Weg, sonst in den größeren Raum, und dann bleibt ihr oberer Rand sichtbar.
 */
export function freiRueckung(stelle: Kasten, menue: Kasten, sicht: Kasten, rand = 12): number {
  // frei und im Bild: nichts tun; hinter der Tastatur oder dem Rand verschwunden zählt wie verdeckt
  const imBild = stelle.oben >= sicht.oben && stelle.unten <= sicht.unten
  if (!ueberlappt(stelle, menue) && imBild) return 0
  const raeume = [
    { oben: sicht.oben, unten: menue.oben },
    { oben: menue.unten, unten: sicht.unten }
  ].filter((r) => r.unten - r.oben > 2 * rand)
  if (!raeume.length) return 0
  // Wo die Stelle ganz hineinpasst, gilt der kürzere Weg; passt sie nirgends, der größere Raum
  const hoehe = stelle.unten - stelle.oben + 2 * rand
  const passend = raeume.filter((r) => r.unten - r.oben >= hoehe)
  const wege = (passend.length ? passend : [raeume.reduce((a, b) => (b.unten - b.oben > a.unten - a.oben ? b : a))]).map((r) => rueckung(stelle, r, rand))
  return wege.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a))
}
