// Rechnen mit Formeln (Lernen 1.17): Einsetzen, Vereinfachen und Kurven für den Graphen. Die Compute Engine (MIT,
// 0.194.2, etwa 1,5 MB gezippt) wird erst beim ersten Gebrauch geladen. Sie rechnet interpretiert, denn die CSP der App
// erlaubt kein eval; `compile()` geht darum nicht, gezeichnet wird mit `mathjsonWert` aus `kern`.
import { mathjsonSymbole, zahlLatex, type MathJson } from '@rl/kern'
import type { ComputeEngine } from '@cortex-js/compute-engine'

/**
 * Was hier von einem Ausdruck der Engine gebraucht wird. Die Typen der Engine verlangen dafür Typwächter (`isFunction`
 * usw.), die als Werte importiert werden müssten und so das späte Laden verhindern würden.
 */
interface BoxedExpression {
  readonly json: unknown
  readonly latex: string
  readonly op1: BoxedExpression
  readonly op2: BoxedExpression
  readonly isNumberLiteral: boolean
  readonly re: number
  readonly im: number
  subs(werte: Record<string, number>): BoxedExpression
  N(): BoxedExpression
  simplify(): BoxedExpression
}
const lies = (ce: ComputeEngine, text: string) => ce.parse(text) as unknown as BoxedExpression

export interface Variable {
  /** Name in MathJSON, z. B. `U_0`, `omega` */
  name: string
  /** Name in LaTeX, z. B. `U_0`, `\omega` */
  latex: string
}

export interface FormelInfo {
  /** Linke Seite bei `… = …`, sonst null */
  links: string | null
  /** Variablen, in die man einsetzen kann: rechts, und links nur, wenn links mehr als ein Name steht */
  variablen: Variable[]
  /** Variablen der rechten Seite (für den Graphen) */
  rechtsVariablen: Variable[]
  /** Rechte Seite als LaTeX, so wie geschrieben */
  rechts: string
}

export type Ergebnis = { latex: string } | { fehler: string }

let motor: Promise<ComputeEngine> | null = null

/** Lädt die Compute Engine einmal; danach sofort */
export function ladeRechner(): Promise<ComputeEngine> {
  motor ??= import('@cortex-js/compute-engine').then((m) => new m.ComputeEngine())
  motor.catch(() => (motor = null))
  return motor
}

/** LaTeX so umschreiben, dass die Engine es wie gemeint liest */
export function vorbereiten(latex: string): string {
  return (
    latex
      // deutsches Komma `1{,}5`; ohne das liest die Engine 15
      .replace(/(\d)\{,\}(\d)/g, '$1.$2')
      // `\varphi` hält die Engine für den Goldenen Schnitt
      .replace(/\\varphi(?![a-zA-Z])/g, '\\operatorname{varphi}')
      .replace(/\\(?:left|right)(?![a-zA-Z])/g, '')
      .trim()
  )
}

/** LaTeX der Engine für die Mitschrift: deutsches Komma, höchstens 6 Stellen, `\varphi` zurück */
export function nachbereiten(latex: string): string {
  return latex
    .replace(/\\(?:mathrm|operatorname)\{varphi\}/g, '\\varphi')
    .replace(/\\tilde\\infty/g, '\\infty')
    .replace(/\d+(?:\\,\d+)*(?:\.\d+(?:\\,\d+)*)?/g, (z) => {
      const n = Number(z.replace(/\\,/g, ''))
      return Number.isFinite(n) && z.includes('.') ? zahlLatex(n) : z.replace(/\\,/g, '')
    })
}

/** Oberstes `=` der Formel; Ungleichungen und `\approx` bleiben unberührt */
function teileGleichung(latex: string): [string | null, string] {
  let tiefe = 0
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i]
    if (c === '{' || c === '(' || c === '[') tiefe++
    else if (c === '}' || c === ')' || c === ']') tiefe--
    else if (c === '=' && tiefe === 0) return [latex.slice(0, i).trim(), latex.slice(i + 1).trim()]
  }
  return [null, latex.trim()]
}

/**
 * Liest LaTeX in einem eigenen Bereich der Engine. Unbekannte Namen gelten erst als reelle Variablen, sonst liest die
 * Engine `U_0 (1 - …)` als Funktion `U_0` statt als Produkt.
 */
function mitFormel<T>(ce: ComputeEngine, latex: string, tun: (b: BoxedExpression) => T): T {
  const text = vorbereiten(latex)
  ce.pushScope()
  let roh: MathJson
  try {
    roh = lies(ce, text).json as MathJson
  } finally {
    ce.popScope()
  }
  ce.pushScope()
  try {
    for (const name of unbekannte(ce, roh)) {
      try {
        ce.declare(name, 'real')
      } catch {
        // schon bekannt: dann so lassen
      }
    }
    return tun(lies(ce, text))
  } finally {
    ce.popScope()
  }
}

/** Namen ohne Bedeutung in der Engine: freie Symbole und Köpfe, die keine Funktion der Engine sind */
function unbekannte(ce: ComputeEngine, j: MathJson): string[] {
  const out = new Set<string>()
  const lauf = (x: MathJson) => {
    if (typeof x === 'string') {
      if (/^[A-Za-z][A-Za-z0-9_]*$/.test(x) && !ce.lookupDefinition(x)) out.add(x)
    } else if (Array.isArray(x)) {
      const [kopf, ...args] = x
      if (typeof kopf === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(kopf) && !ce.lookupDefinition(kopf)) out.add(kopf)
      args.forEach(lauf)
    }
  }
  lauf(j)
  return [...out]
}

function fehlerIn(j: MathJson): boolean {
  return JSON.stringify(j).includes('"Error"')
}

function variablenVon(ce: ComputeEngine, j: MathJson): Variable[] {
  return mathjsonSymbole(j).map((name) => ({ name, latex: nachbereiten((ce.box(name) as unknown as BoxedExpression).latex) }))
}

/** Was die Formel enthält: Seiten und Variablen; null, wenn die Engine sie nicht lesen kann */
export async function formelInfo(latex: string): Promise<FormelInfo | null> {
  const ce = await ladeRechner()
  const [links, rechts] = teileGleichung(latex)
  return mitFormel(ce, latex, (b) => {
    const j = b.json as MathJson
    if (fehlerIn(j)) return null
    const rechtsJ = links === null ? j : (b.op2.json as MathJson)
    const linksJ = links === null ? null : (b.op1.json as MathJson)
    const rechtsVariablen = variablenVon(ce, rechtsJ)
    const variablen = linksJ === null || typeof linksJ === 'string' ? rechtsVariablen : variablenVon(ce, j)
    return { links, rechts, variablen, rechtsVariablen }
  })
}

function alsZahl(b: BoxedExpression): number | null {
  const n = b.N()
  if (!n.isNumberLiteral) return null
  if (n.im !== 0 && !Number.isNaN(n.im)) return NaN
  return n.re
}

/**
 * Setzt Werte ein und rechnet aus. `U = R I` mit R = 100 und I = 0,1 ergibt `U = 10`; fehlen Werte, bleibt der Rest als
 * Formel stehen. Steht links mehr als ein Name, wird auf beiden Seiten eingesetzt.
 */
export async function setzeEin(latex: string, werte: Record<string, number>): Promise<Ergebnis> {
  const ce = await ladeRechner()
  const [links] = teileGleichung(latex)
  return mitFormel(ce, latex, (b) => {
    if (fehlerIn(b.json as MathJson)) return { fehler: 'Die Formel lässt sich nicht lesen.' }
    const seite = (s: BoxedExpression): string | null => {
      const e = s.subs(werte)
      const n = alsZahl(e)
      if (n !== null) return Number.isNaN(n) ? null : zahlLatex(n)
      return nachbereiten(e.N().latex)
    }
    if (links === null) {
      const r = seite(b)
      return r === null ? { fehler: 'Das Ergebnis ist keine reelle Zahl.' } : { latex: r }
    }
    const linksEinfach = typeof b.op1.json === 'string'
    const r = seite(b.op2)
    const l = linksEinfach ? links : seite(b.op1)
    if (r === null || l === null) return { fehler: 'Das Ergebnis ist keine reelle Zahl.' }
    return { latex: `${l} = ${r}` }
  })
}

/** Vereinfacht die rechte Seite (oder die ganze Formel, wenn sie kein `=` hat) */
export async function vereinfache(latex: string): Promise<Ergebnis> {
  const ce = await ladeRechner()
  const [links] = teileGleichung(latex)
  return mitFormel(ce, latex, (b) => {
    if (fehlerIn(b.json as MathJson)) return { fehler: 'Die Formel lässt sich nicht lesen.' }
    const rechts = links === null ? b : b.op2
    const einfach = nachbereiten(rechts.simplify().latex)
    return { latex: links === null ? einfach : `${links} = ${einfach}` }
  })
}

export interface Kurve {
  json: MathJson
  variablen: Variable[]
}

/** Eine Kurve des Graphen als MathJSON für `mathjsonWert`; null, wenn sie sich nicht lesen lässt */
export async function kurve(latex: string): Promise<Kurve | null> {
  const ce = await ladeRechner()
  return mitFormel(ce, latex, (b) => {
    const json = b.json as MathJson
    if (fehlerIn(json)) return null
    return { json, variablen: variablenVon(ce, json) }
  })
}

/** MathJSON-Name eines Namens in LaTeX (`\omega` → `omega`), damit Wertzeilen des Graphen zu den Kurven passen */
export async function symbolName(latex: string): Promise<string | null> {
  const ce = await ladeRechner()
  return mitFormel(ce, latex, (b) => {
    const j = b.json
    return typeof j === 'string' ? j : null
  })
}
