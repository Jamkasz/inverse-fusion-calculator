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
