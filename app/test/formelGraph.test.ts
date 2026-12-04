// @vitest-environment happy-dom
// Formel in der Mitschrift (Lernen 1.17): Menü Einsetzen/Vereinfachen/Graph und der Graph unter einem ```graph-Block,
// gegen einen echten CodeMirror-Editor und die echte Compute Engine
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { EditorState, EditorSelection } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { history, undo } from '@codemirror/commands'
import type { EditorGriff } from '@rl/oberflaeche'
import { formelStelle, useFormelMenue } from '../src/FormelMenue'
import { graphImEditor, setzeWertImEditor } from '../src/graphImEditor'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let wurzel: HTMLDivElement
let root: Root
let view: EditorView
let meldungen: { text: string; rueckgaengig?: () => void }[]
const merke = (e: Event) => meldungen.push((e as CustomEvent).detail)

function editor(text: string, anker: number, kopf = anker) {
  view = new EditorView({ state: EditorState.create({ doc: text, selection: EditorSelection.single(anker, kopf), extensions: [history(), graphImEditor] }), parent: wurzel })
  return view
}
const griff = { current: { view: () => view, einfuegen: () => {}, fokus: () => {} } as EditorGriff }

let menue: { oeffne: () => void; menue: ReactNode }
function Huelle() {
  menue = useFormelMenue(griff)
  return h('div', null, menue.menue)
}

function tippe(el: HTMLInputElement, wert: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, wert)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
const knopf = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)!

beforeEach(() => {
  meldungen = []
  addEventListener('rvx:meldung', merke)
  wurzel = document.createElement('div')
  document.body.append(wurzel)
  root = createRoot(wurzel.appendChild(document.createElement('div')))
})
afterEach(() => {
  removeEventListener('rvx:meldung', merke)
  act(() => root.unmount())
  view?.destroy()
  wurzel.remove()
})

describe('Formel am Cursor', () => {
  it('findet die Formel um den Cursor, eine markierte Formel ohne $ und sonst nichts', () => {
    const text = 'Ohm: $I = \\frac{U}{R}$ und\nU = R I'
    expect(formelStelle(editor(text, 8).state)?.latex).toBe('I = \\frac{U}{R}')
    view.destroy()
    const s = formelStelle(editor(text, text.indexOf('U = '), text.length).state)
    expect(s).toMatchObject({ latex: 'U = R I', block: false })
    view.destroy()
    expect(formelStelle(editor(text, 1).state)).toBeNull()
  })
})

describe('Menü Formel', () => {
  const TEXT = 'Ohm: $I = \\frac{U}{R}$ gilt.\nWeiter'

  it('setzt Werte ein und schreibt das Ergebnis als Formelzeile darunter; Rückgängig nimmt es wieder weg', async () => {
    editor(TEXT, 8)
    await act(() => root.render(h(Huelle)))
    await act(() => menue.oeffne())
    await vi.waitFor(() => expect(document.querySelector('[aria-label="Wert für U"]')).not.toBeNull(), { timeout: 5000 })
    expect([...document.querySelectorAll('.formel-feld input')].map((i) => i.getAttribute('aria-label'))).toEqual(['Wert für U', 'Wert für R'])
    expect(knopf('Einsetzen').disabled).toBe(true)
    await act(() => tippe(document.querySelector('[aria-label="Wert für U"]')!, '10'))
    await act(() => tippe(document.querySelector('[aria-label="Wert für R"]')!, '1 000'))
    await act(() => knopf('Einsetzen').click())
    await vi.waitFor(() => expect(view.state.doc.toString()).toBe('Ohm: $I = \\frac{U}{R}$ gilt.\n\n$$I = 0{,}01$$\nWeiter'))
    expect(document.querySelector('dialog')).toBeNull()
    expect(meldungen.at(-1)?.text).toBe('Ergebnis eingefügt')
    // Strg+Z im Editor wirkt wie beim Tippen
    undo(view)
    expect(view.state.doc.toString()).toBe(TEXT)
  })

  it('Rückgängig in der Meldung entfernt genau das Eingefügte', async () => {
    editor(TEXT, 8)
    await act(() => root.render(h(Huelle)))
    await act(() => menue.oeffne())
    await vi.waitFor(() => expect(knopf('Graph').disabled).toBe(false), { timeout: 5000 })
    await act(() => tippe(document.querySelector('[aria-label="Wert für U"]')!, '10'))
    await act(() => knopf('Graph').click())
    expect(view.state.doc.toString()).toBe('Ohm: $I = \\frac{U}{R}$ gilt.\n\n```graph\nI = \\frac{U}{R}\nR: -10 .. 10\nU = 10\n```\nWeiter')
    meldungen.at(-1)!.rueckgaengig!()
    expect(view.state.doc.toString()).toBe(TEXT)
  })

  it('vereinfacht und sagt, wenn es nicht einfacher geht', async () => {
    editor('$$f = \\frac{x^2 - 1}{x - 1}$$', 3)
    await act(() => root.render(h(Huelle)))
    await act(() => menue.oeffne())
    await vi.waitFor(() => expect(knopf('Vereinfachen').disabled).toBe(false), { timeout: 5000 })
    await act(() => knopf('Vereinfachen').click())
    await vi.waitFor(() => expect(view.state.doc.toString()).toBe('$$f = \\frac{x^2 - 1}{x - 1}$$\n\n$$f = x+1$$'))
    view.destroy()
    editor('$x+1$', 2)
    await act(() => menue.oeffne())
    await vi.waitFor(() => expect(knopf('Vereinfachen').disabled).toBe(false), { timeout: 5000 })
    await act(() => knopf('Vereinfachen').click())
    await vi.waitFor(() => expect(document.querySelector('[role="status"]')?.textContent).toBe('Einfacher geht es nicht.'))
    expect(view.state.doc.toString()).toBe('$x+1$')
  })

  it('ohne Formel am Cursor nur ein Hinweis', async () => {
    editor('Kein Rechnen hier', 2)
    await act(() => root.render(h(Huelle)))
    await act(() => menue.oeffne())
    expect(document.querySelector('dialog')).toBeNull()
    expect(meldungen.at(-1)?.text).toContain('Cursor in eine Formel')
  })
})

describe('Graph im Editor', () => {
  const BLOCK = 'Ladekurve\n```graph\nu = U_0 (1 - e^{-t/(R C)})\nt: 0 .. 5\nU_0 = 10\nR = 1000\nC = 0,001\n```\nDanach'

  it('zeichnet unter dem Block Kurve, Achsen und je Wert einen Schieber', async () => {
    editor(BLOCK, 0)
    await vi.waitFor(() => expect(wurzel.querySelectorAll('.cm-graph path.graph-kurve').length).toBeGreaterThan(0), { timeout: 5000 })
    expect([...wurzel.querySelectorAll('.graph-schieber input[type="range"]')].map((i) => i.getAttribute('aria-label'))).toEqual(['Schieber für U_0', 'Schieber für R', 'Schieber für C'])
    // t von 0 bis 5 (schmal, ohne gemessene Breite: Schritt 2), die Kurve läuft von 0 auf knapp 10
    const zahlen = [...wurzel.querySelectorAll('.graph-zahl')].map((t) => t.textContent)
    expect(zahlen).toContain('4')
    expect(zahlen).toContain('10')
    expect(zahlen).not.toContain('12')
  })

  it('ein eingetippter Wert ändert nur die Wertzeile, Strg+Z stellt sie wieder her', async () => {
    editor(BLOCK, 0)
    await vi.waitFor(() => expect(wurzel.querySelector('[aria-label="C genau"]')).not.toBeNull(), { timeout: 5000 })
    const feld = wurzel.querySelector<HTMLInputElement>('[aria-label="C genau"]')!
    await act(() => feld.focus())
    await act(() => tippe(wurzel.querySelector<HTMLInputElement>('[aria-label="C genau"]')!, '0,002'))
    await act(() => wurzel.querySelector<HTMLInputElement>('[aria-label="C genau"]')!.blur())
    expect(view.state.doc.toString()).toBe(BLOCK.replace('C = 0,001', 'C = 0,002'))
    undo(view)
    expect(view.state.doc.toString()).toBe(BLOCK)
  })

  it('zeigt, welcher Wert fehlt, und setzt ihn auf Wunsch', async () => {
    editor('```graph\na x^2\n```', 0)
    // der Name steht als Formel (KaTeX) im Knopf
    const fehlt = () => [...wurzel.querySelectorAll<HTMLButtonElement>('.graph-zeile button')].find((b) => b.textContent!.startsWith('Wert für') && b.textContent!.endsWith('fehlt: 1 setzen'))
    await vi.waitFor(() => expect(fehlt()).toBeTruthy(), { timeout: 5000 })
    await act(() => fehlt()!.click())
    expect(view.state.doc.toString()).toBe('```graph\na x^2\na = 1\n```')
  })

  it('setzt Werte auch im zweiten von zwei Blöcken richtig', () => {
    const text = '```graph\nx\na = 1\n```\n\n```graph\nb x\nb = 2\n```'
    editor(text, 0)
    setzeWertImEditor(view, text.length, 'b', 3)
    expect(view.state.doc.toString()).toBe(text.replace('b = 2', 'b = 3'))
  })
})
