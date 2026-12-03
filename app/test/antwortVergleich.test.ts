// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, createElement as h, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { DatenAnbieter, Platte, ablageImSpeicher } from '@rl/oberflaeche'
import { AbrufMitLoesung, useAbruf } from '../src/Abruf'
import { KartenAbruf } from '../src/Lernen'

// Echtes React-DOM: Nach dem Aufdecken steht die eigene Antwort neben der Lösung (Nils 2026-11-30).
// Bis v0.35.0 wurde die Schreibfläche beim Aufdecken ausgehängt, die Handschrift war danach weg.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let wurzel: HTMLDivElement
let root: Root
const warte = () => act(() => new Promise((r) => setTimeout(r, 0)))
const zeige = async (el: ReturnType<typeof h>) => {
  await act(() => root.render(h(DatenAnbieter, { optionen: { ablage: ablageImSpeicher(new Platte(), { stumm: true }), wartezeit: 10 } }, el)))
  await warte()
}
const $ = (sel: string) => wurzel.querySelector<HTMLElement>(sel)
const knopf = (text: string) => [...wurzel.querySelectorAll('button')].find((b) => b.textContent === text)!

/** Ein Strich mit der Maus über die Schreibfläche, wie ihn die Tintenebene bekommt */
async function schreibe() {
  const svg = $('.schreibflaeche svg')!
  const ev = (typ: string, x: number) => new PointerEvent(typ, { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: 10 })
  await act(() => {
    svg.dispatchEvent(ev('pointerdown', 10))
    svg.dispatchEvent(ev('pointermove', 30))
    svg.dispatchEvent(ev('pointermove', 60))
    svg.dispatchEvent(ev('pointerup', 60))
  })
  await warte()
}

async function tippe(text: string) {
  await act(() => knopf('Tippen').click())
  const feld = $('textarea')! as HTMLTextAreaElement
  const setze = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
  await act(() => {
    setze.call(feld, text)
    feld.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

/** Karte mit Aufdecken und „Weiter“ wie in der Lernrunde */
function Runde() {
  const [i, setI] = useState(0)
  const [offen, setOffen] = useState(false)
  return h(
    'div',
    null,
    h(KartenAbruf, { key: i, frage: 'Frage', antwort: 'Die Lösung', offen }),
    h('button', { type: 'button', onClick: () => setOffen(true) }, 'Aufdecken'),
    h('button', { type: 'button', onClick: () => (setI(i + 1), setOffen(false)) }, 'Weiter')
  )
}

beforeEach(() => {
  wurzel = document.createElement('div')
  document.body.append(wurzel)
  root = createRoot(wurzel)
})
afterEach(() => {
  act(() => root.unmount())
  wurzel.remove()
})

describe('Eigene Antwort neben der Lösung', () => {
  it('die Handschrift bleibt nach dem Aufdecken stehen, eingefroren, neben der Lösung', async () => {
    await zeige(h(Runde))
    await schreibe()
    const strich = $('.schreibflaeche path')
    expect(strich).not.toBeNull()
    await act(() => knopf('Aufdecken').click())
    // derselbe Strich, nicht neu gezeichnet: die Fläche wurde nicht ausgehängt
    expect($('.schreibflaeche path')).toBe(strich)
    expect($('.vergleich')!.classList.contains('zwei')).toBe(true)
    expect($('.vergleich-eigen')!.hidden).toBe(false)
    expect($('.schreibflaeche')!.style.display).toBe('')
    expect($('.schreibflaeche')!.inert).toBe(true)
    expect($('.vergleich-eigen')!.textContent).toContain('Deine Antwort')
    expect($('.vergleich .antwort')!.textContent).toContain('Die Lösung')
    // keine Werkzeuge mehr: man vergleicht, man schreibt nicht weiter
    expect($('.schreib-werkzeug')).toBeNull()
  })

  it('getippter Text steht nach dem Aufdecken gesetzt da, mit Formeln wie die Lösung', async () => {
    await zeige(h(Runde))
    await tippe('Es gilt $x^2$')
    await act(() => knopf('Aufdecken').click())
    expect($('textarea')).toBeNull()
    const getippt = $('.abruf-text.fest')!
    expect(getippt.textContent).toContain('Es gilt')
    expect(getippt.querySelector('.katex')).not.toBeNull()
    // keine Striche: die leere Fläche bleibt versteckt
    expect($('.schreibflaeche')!.style.display).toBe('none')
    expect($('.vergleich')!.classList.contains('zwei')).toBe(true)
  })

  it('ohne eigene Antwort nur die Lösung, wie bisher', async () => {
    await zeige(h(Runde))
    await act(() => knopf('Aufdecken').click())
    expect($('.vergleich')!.classList.contains('zwei')).toBe(false)
    expect($('.vergleich-eigen')!.hidden).toBe(true)
    expect($('.vergleich .antwort')!.textContent).toBe('Die Lösung')
    expect(wurzel.textContent).not.toContain('Deine Antwort')
  })

  it('nur Leerzeichen getippt oder alles radiert zählt als leer', async () => {
    await zeige(h(Runde))
    await schreibe()
    await act(() => knopf('Leeren').click())
    await warte()
    await tippe('   ')
    await act(() => knopf('Aufdecken').click())
    expect($('.vergleich')!.classList.contains('zwei')).toBe(false)
  })

  it('die nächste Karte beginnt leer und beschreibbar', async () => {
    await zeige(h(Runde))
    await schreibe()
    await act(() => knopf('Aufdecken').click())
    await act(() => knopf('Weiter').click())
    await warte()
    expect($('.schreibflaeche path')).toBeNull()
    expect($('.schreibflaeche')!.inert).toBe(false)
    expect($('.schreib-werkzeug')).not.toBeNull()
    expect($('.vergleich .antwort')).toBeNull()
  })

  it('beim Bearbeiten der Karte bleibt die eigene Antwort, die Lösung nicht', async () => {
    function Bearbeiten() {
      const abruf = useAbruf()
      return h(AbrufMitLoesung, { abruf, offen: true, loesung: null })
    }
    await zeige(h(Bearbeiten))
    expect($('.vergleich .antwort')).toBeNull()
  })
})
