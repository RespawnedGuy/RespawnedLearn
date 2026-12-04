// Schneller Rechner für MathJSON (das Format der Compute Engine), damit ein Graph Hunderte Punkte je Kurve in wenigen
// Millisekunden zeichnet. Rein und ohne Bibliothek: Die Compute Engine in `oberflaeche` macht aus LaTeX MathJSON, hier
// wird es nur noch eingesetzt. Was der Rechner nicht kennt, ergibt NaN; der Graph zeigt dort eine Lücke.

export type MathJson = number | string | { num: string } | { sym: string } | MathJson[] | { fn: MathJson[] }

const KONSTANTEN: Record<string, number> = {
  Pi: Math.PI,
  ExponentialE: Math.E,
  GoldenRatio: (1 + Math.sqrt(5)) / 2,
  PositiveInfinity: Infinity,
  NegativeInfinity: -Infinity,
  NaN: NaN,
  Half: 0.5
}

const EINS: Record<string, (a: number) => number> = {
  Negate: (a) => -a,
  Sqrt: Math.sqrt,
  Abs: Math.abs,
  Exp: Math.exp,
  Ln: Math.log,
  Sin: Math.sin,
  Cos: Math.cos,
  Tan: Math.tan,
  Cot: (a) => 1 / Math.tan(a),
  Sec: (a) => 1 / Math.cos(a),
  Csc: (a) => 1 / Math.sin(a),
  Arcsin: Math.asin,
  Arccos: Math.acos,
  Arctan: Math.atan,
  Sinh: Math.sinh,
  Cosh: Math.cosh,
  Tanh: Math.tanh,
  Arsinh: Math.asinh,
  Arcosh: Math.acosh,
  Artanh: Math.atanh,
  Floor: Math.floor,
  Ceil: Math.ceil,
  Round: Math.round,
  Sign: Math.sign,
  Factorial: fakultaet,
  Square: (a) => a * a
}

function fakultaet(n: number): number {
  if (!Number.isInteger(n) || n < 0) return NaN
  let r = 1
  for (let i = 2; i <= n; i++) r *= i
  return r
}

/** Kopf und Argumente einer Funktion, auch in der Langform `{fn: […]}` */
function teile(j: MathJson): [string, MathJson[]] | null {
  const liste = Array.isArray(j) ? j : typeof j === 'object' && j !== null && 'fn' in j ? j.fn : null
  if (!liste || typeof liste[0] !== 'string') return null
  return [liste[0], liste.slice(1)]
}

/** Wert eines Ausdrucks für die gegebenen Variablen; Unbekanntes ergibt NaN */
export function mathjsonWert(j: MathJson, werte: Record<string, number>): number {
  if (typeof j === 'number') return j
  if (typeof j === 'string') return j in werte ? werte[j] : (KONSTANTEN[j] ?? NaN)
  if (typeof j === 'object' && j !== null && !Array.isArray(j)) {
    if ('num' in j) return Number(j.num.replace(/\.\.\.$/, ''))
    if ('sym' in j) return mathjsonWert(j.sym, werte)
  }
  const t = teile(j)
  if (!t) return NaN
  const [kopf, args] = t
  const w = (i: number) => mathjsonWert(args[i], werte)
  const eins = EINS[kopf]
  if (eins && args.length === 1) return eins(w(0))
  switch (kopf) {
    case 'Add':
      return args.reduce<number>((s, a) => s + mathjsonWert(a, werte), 0)
    case 'Multiply':
      return args.reduce<number>((s, a) => s * mathjsonWert(a, werte), 1)
    case 'Subtract':
      return args.length === 1 ? -w(0) : w(0) - w(1)
    case 'Divide':
    case 'Rational':
      return w(0) / w(1)
    case 'Power':
      return potenz(w(0), w(1))
    case 'Root':
      return wurzel(w(0), w(1))
    case 'Log':
      return args.length > 1 ? Math.log(w(0)) / Math.log(w(1)) : Math.log10(w(0))
    case 'Lb':
      return Math.log2(w(0))
    case 'Lg':
      return Math.log10(w(0))
    case 'Max':
      return Math.max(...args.map((a) => mathjsonWert(a, werte)))
    case 'Min':
      return Math.min(...args.map((a) => mathjsonWert(a, werte)))
    case 'Arctan2':
      return Math.atan2(w(0), w(1))
    case 'Delimiter':
      return args.length === 1 ? w(0) : NaN
    default:
      return NaN
  }
}

/** Ungerade Wurzeln negativer Zahlen sind reell (∛−8 = −2), das kann `Math.pow` nicht */
function wurzel(a: number, n: number): number {
  if (a < 0 && Number.isInteger(n) && n % 2 === 1) return -Math.pow(-a, 1 / n)
  return Math.pow(a, 1 / n)
}

function potenz(a: number, b: number): number {
  if (a < 0 && !Number.isInteger(b)) {
    // x^{1/3} als reelle Wurzel, wenn der Kehrwert eine ungerade ganze Zahl ist
    const k = 1 / b
    if (Math.abs(k - Math.round(k)) < 1e-9) return wurzel(a, Math.round(k))
  }
  return Math.pow(a, b)
}

/** Freie Variablen eines Ausdrucks (ohne Konstanten wie Pi und ohne Funktionsnamen), in der Reihenfolge des Auftretens */
export function mathjsonSymbole(j: MathJson): string[] {
  const out: string[] = []
  const lauf = (x: MathJson) => {
    if (typeof x === 'string') {
      if (!(x in KONSTANTEN) && !out.includes(x)) out.push(x)
      return
    }
    if (typeof x === 'object' && x !== null && !Array.isArray(x) && 'sym' in x) return lauf(x.sym)
    const t = teile(x)
    if (t) t[1].forEach(lauf)
  }
  lauf(j)
  return out
}
