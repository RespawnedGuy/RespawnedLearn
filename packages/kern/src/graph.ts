// Graph-Block in der Mitschrift (Vertrag Lernen 1.17): ein Codeblock ```graph mit Bereichen, Werten und Kurven. Rein:
// lesen, einen Wert ändern (Schieber), einen neuen Block aus einer Formel bauen. Gerechnet wird in `oberflaeche`.
import { liesZahl } from './formelText'

export interface GraphBereich {
  name: string
  von: number
  bis: number
}
export interface GraphWert {
  name: string
  wert: number
  /** Zeile im Block, ab 0 */
  zeile: number
}
export interface GraphKurve {
  /** Linke Seite bei `name = …`, sonst null */
  name: string | null
  /** Was gezeichnet wird (rechte Seite) */
  latex: string
  zeile: number
}
export interface Graph {
  x: GraphBereich
  y: GraphBereich | null
  werte: GraphWert[]
  kurven: GraphKurve[]
}

export const GRAPH_STANDARD: GraphBereich = { name: 'x', von: -10, bis: 10 }

const BEREICH = /^\s*([^:=]+?)\s*:\s*(\S+)\s*\.\.\s*(\S+)\s*$/
const WERT = /^\s*([^=]+?)\s*=\s*([-+]?[\d.,\s]+(?:e[-+]?\d+)?)\s*$/i

/** Liest den Inhalt eines Graph-Blocks (ohne die ```-Zeilen) */
export function liesGraph(inhalt: string): Graph {
  const bereiche: GraphBereich[] = []
  const werte: GraphWert[] = []
  const kurven: GraphKurve[] = []
  inhalt.split('\n').forEach((roh, zeile) => {
    const z = roh.trim()
    if (!z || z.startsWith('%')) return
    const b = BEREICH.exec(z)
    if (b) {
      const von = liesZahl(b[2])
      const bis = liesZahl(b[3])
      if (von !== null && bis !== null && von !== bis) {
        bereiche.push({ name: b[1], von: Math.min(von, bis), bis: Math.max(von, bis) })
        return
      }
    }
    const w = WERT.exec(z)
    const zahl = w ? liesZahl(w[2]) : null
    if (w && zahl !== null) {
      werte.push({ name: w[1], wert: zahl, zeile })
      return
    }
    const gleich = obersteGleich(z)
    if (gleich > 0) kurven.push({ name: z.slice(0, gleich).trim(), latex: z.slice(gleich + 1).trim(), zeile })
    else kurven.push({ name: null, latex: z, zeile })
  })
  return { x: bereiche[0] ?? GRAPH_STANDARD, y: bereiche[1] ?? null, werte, kurven }
}

/** Erstes `=` außerhalb von Klammern; -1, wenn keins */
function obersteGleich(s: string): number {
  let tiefe = 0
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === '{' || c === '(' || c === '[') tiefe++
    else if (c === '}' || c === ')' || c === ']') tiefe--
    else if (c === '=' && tiefe === 0 && s[i - 1] !== '\\') return i
  }
  return -1
}

/** Zahl für eine Wertzeile: höchstens 6 gültige Stellen, Komma, wenn die Zeile vorher eins hatte */
export function zahlFuerZeile(n: number, komma = false): string {
  const s = String(Number(n.toPrecision(6)))
  return komma ? s.replace('.', ',') : s
}

/** Setzt den Wert einer Variablen: ändert nur ihre Wertzeile, fehlt sie, kommt eine neue ans Ende */
export function setzeWert(inhalt: string, name: string, wert: number): string {
  const zeilen = inhalt.split('\n')
  const alt = liesGraph(inhalt).werte.find((w) => w.name === name)
  if (alt) {
    const roh = zeilen[alt.zeile]
    const einzug = /^\s*/.exec(roh)![0]
    const komma = /=\s*[-+]?\d*,\d/.test(roh)
    zeilen[alt.zeile] = `${einzug}${name} = ${zahlFuerZeile(wert, komma)}`
    return zeilen.join('\n')
  }
  const ende = zeilen.length && zeilen[zeilen.length - 1].trim() === '' ? zeilen.length - 1 : zeilen.length
  zeilen.splice(ende, 0, `${name} = ${zahlFuerZeile(wert)}`)
  return zeilen.join('\n')
}

/** Bevorzugte Variable der waagerechten Achse */
export function achsenVariable(variablen: string[]): string | null {
  for (const v of ['x', 't', 'omega', 'f', 'phi', 'varphi', 'n']) if (variablen.includes(v)) return v
  return variablen[0] ?? null
}

/**
 * Neuer Graph-Block aus einer Formel. `variablen` sind die freien Variablen der rechten Seite (von der Compute Engine),
 * `latex` gibt zu einer Variablen den Namen in LaTeX. Die waagerechte Achse wird die bevorzugte Variable ohne
 * bekannten Wert; alle anderen bekommen ihren Wert aus `werte`, sonst 1.
 */
export function graphBlock(formel: string, variablen: string[], latex: (v: string) => string = (v) => v, werte: Record<string, number> = {}): string {
  const achse = achsenVariable(variablen.filter((v) => !(v in werte))) ?? achsenVariable(variablen)
  const zeilen = [formel.trim()]
  if (achse) {
    const nichtNegativ = ['t', 'omega', 'f', 'n'].includes(achse)
    zeilen.push(`${latex(achse)}: ${nichtNegativ ? 0 : -10} .. 10`)
  }
  for (const v of variablen) if (v !== achse) zeilen.push(`${latex(v)} = ${zahlFuerZeile(werte[v] ?? 1)}`)
  return '```graph\n' + zeilen.join('\n') + '\n```'
}

export interface GraphStelle {
  /** Ganzer Block samt ```-Zeilen */
  von: number
  bis: number
  /** Nur der Inhalt zwischen den ```-Zeilen */
  inhaltVon: number
  inhaltBis: number
  inhalt: string
}

/** Alle Graph-Blöcke eines Textes; ein nicht geschlossener Block zählt nicht */
export function graphBloecke(text: string): GraphStelle[] {
  const out: GraphStelle[] = []
  const re = /^```(.*)$/gm
  let offen: { von: number; inhaltVon: number; graph: boolean } | null = null
  for (const m of text.matchAll(re)) {
    if (!offen) {
      const sprache = m[1].trim().toLowerCase()
      offen = { von: m.index!, inhaltVon: Math.min(text.length, m.index! + m[0].length + 1), graph: sprache === 'graph' }
    } else if (m[1].trim() === '') {
      if (offen.graph) {
        const inhaltBis = Math.max(offen.inhaltVon, m.index! - 1)
        out.push({ von: offen.von, bis: m.index! + m[0].length, inhaltVon: offen.inhaltVon, inhaltBis, inhalt: text.slice(offen.inhaltVon, inhaltBis) })
      }
      offen = null
    }
  }
  return out
}
