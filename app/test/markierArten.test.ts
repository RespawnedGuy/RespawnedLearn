// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, createElement as h, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Werkzeugleiste, liesMarkierArt, markierArt, setzeMarkierArt, type Werkzeug } from '@rl/oberflaeche'
import type { Farbe } from '@rl/kern'

// Markieren aufgeteilt (Nils 2026-12-04): am PC je Art ein Knopf, am Handy ein Knopf, dessen zweites Antippen die
// Arten zeigt. Die Art bleibt je Gerät gespeichert.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let wurzel: HTMLDivElement
let root: Root
let werkzeug: Werkzeug = 'stift'

function setzeBreite(schmal: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('max-width: 720px') ? schmal : false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {}
  })) as unknown as typeof window.matchMedia
}

function Leiste() {
  const [w, setW] = useState<Werkzeug>('stift')
  const [f, setF] = useState<Farbe>('alltag')
  werkzeug = w
  return h(Werkzeugleiste, { werkzeug: w, farbe: f, onWerkzeug: setW, onFarbe: setF })
}

const knoepfe = () => [...wurzel.querySelectorAll<HTMLButtonElement>('.fl-zeile button')].map((b) => b.dataset.fn)
const fn = (id: string) => wurzel.querySelector<HTMLButtonElement>(`[data-fn="${id}"]`)!

beforeEach(() => {
  localStorage.clear()
  setzeMarkierArt('baustein')
  wurzel = document.createElement('div')
  document.body.append(wurzel)
  root = createRoot(wurzel)
})
afterEach(() => {
  act(() => root.unmount())
  wurzel.remove()
})

describe('Art des Markierens', () => {
  it('liest nur bekannte Arten, sonst Baustein', () => {
    expect(liesMarkierArt('lernkarte')).toBe('lernkarte')
    expect(liesMarkierArt('kopieren')).toBe('kopieren')
    expect(liesMarkierArt('formel')).toBe('baustein')
    expect(liesMarkierArt(null)).toBe('baustein')
  })

  it('bleibt je Gerät gespeichert', () => {
    setzeMarkierArt('kopieren')
    expect(localStorage.getItem('rl-markierart')).toBe('kopieren')
    expect(markierArt()).toBe('kopieren')
  })
})

describe('Werkzeugleiste mit aufgeteiltem Markieren', () => {
  it('zeigt am PC Markieren, Lernkarte und Kopieren nebeneinander', async () => {
    setzeBreite(false)
    await act(() => root.render(h(Leiste)))
    expect(knoepfe()).toEqual(['lesen', 'stift', 'markieren', 'art-lernkarte', 'art-kopieren', 'radierer'])
    await act(() => fn('art-lernkarte').click())
    expect(werkzeug).toBe('markieren')
    expect(markierArt()).toBe('lernkarte')
    expect(fn('art-lernkarte').getAttribute('aria-pressed')).toBe('true')
    expect(fn('markieren').getAttribute('aria-pressed')).toBe('false')
  })

  it('wählt mit den Tasten M, K und C, nicht beim Schreiben in ein Feld und nicht mit Strg', async () => {
    setzeBreite(false)
    await act(() => root.render(h(Leiste)))
    await act(() => {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }))
    })
    expect(markierArt()).toBe('lernkarte')
    expect(werkzeug).toBe('markieren')
    await act(() => {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true }))
    })
    expect(markierArt()).toBe('lernkarte')
    await act(() => {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }))
    })
    expect(markierArt()).toBe('kopieren')
    await act(() => {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }))
    })
    expect(markierArt()).toBe('baustein')
  })

  it('hat am Handy einen Knopf; ein zweites Antippen zeigt die Arten statt der Farben', async () => {
    setzeBreite(true)
    setzeMarkierArt('lernkarte')
    await act(() => root.render(h(Leiste)))
    expect(knoepfe()).toEqual(['lesen', 'stift', 'markieren', 'radierer'])
    // trägt Namen der gewählten Art
    expect(fn('markieren').textContent).toBe('Lernkarte')
    await act(() => fn('markieren').click())
    expect(werkzeug).toBe('markieren')
    expect(wurzel.querySelector('.fl-arten')).toBeNull()
    await act(() => fn('markieren').click())
    const arten = [...wurzel.querySelectorAll<HTMLButtonElement>('.fl-arten button')]
    expect(arten.map((b) => b.textContent)).toEqual(['Markieren', 'Lernkarte', 'Kopieren'])
    await act(() => arten[2].click())
    expect(markierArt()).toBe('kopieren')
    expect(wurzel.querySelector('.fl-arten')).toBeNull()
    expect(fn('markieren').textContent).toBe('Kopieren')
    // die Farben sind wieder da
    expect(wurzel.querySelector('.fl-farben[aria-label="Farbe"]')).not.toBeNull()
  })
})
