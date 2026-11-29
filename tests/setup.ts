import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'

// App writes the current build into the address-bar hash. Reset it between
// tests so one UI test can never inherit another test's shared link.
afterEach(() => {
  if (typeof window !== 'undefined') {
    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search,
    )
  }
})

// jsdom 29 does not implement the modal <dialog> methods. Stub them once so
// library tests get the two pieces of native behaviour the UI depends on:
// the `open` attribute, the `close` event, and focus restoration to the
// element that was focused before `showModal()`.
const focusBeforeOpen = new WeakMap<HTMLDialogElement, HTMLElement | null>()

function installDialogStubs() {
  if (typeof HTMLDialogElement === 'undefined') return

  const proto = HTMLDialogElement.prototype as HTMLDialogElement & {
    showModal?: () => void
    close?: () => void
  }

  if (typeof proto.showModal !== 'function') {
    proto.showModal = function (this: HTMLDialogElement) {
      if (this.hasAttribute('open')) return
      const active = document.activeElement
      focusBeforeOpen.set(
        this,
        active instanceof HTMLElement ? active : null,
      )
      this.setAttribute('open', '')
    }
  }

  if (typeof proto.close !== 'function') {
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      const previous = focusBeforeOpen.get(this) ?? null
      if (previous !== null && previous.isConnected) previous.focus()
      this.dispatchEvent(new Event('close'))
    }
  }
}

installDialogStubs()
