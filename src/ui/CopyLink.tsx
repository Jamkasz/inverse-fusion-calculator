import { useEffect, useRef, useState } from 'react'

type CopyLinkProps = {
  /** Disables the control while there is no shareable build in the address. */
  disabled?: boolean
}

const COPIED_TIMEOUT_MS = 2000

/**
 * Copies the current page URL (hash included) to the clipboard. When the
 * Clipboard API is missing or refuses, a focused read-only field holds the URL
 * so the visitor can copy it by hand. Presentational; owns only its own
 * transient status.
 */
export default function CopyLink({ disabled = false }: CopyLinkProps) {
  const [copied, setCopied] = useState(false)
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)

  function clearTimer() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearTimer()
    }
  }, [])

  // Focus and select the fallback as soon as it appears, so a manual copy is
  // one keystroke away without a dialog.
  useEffect(() => {
    if (fallbackUrl === null) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [fallbackUrl])

  async function copy() {
    if (disabled) return

    clearTimer()
    setCopied(false)
    setFallbackUrl(null)

    // The full address, not location.hash: a shared link needs the app URL too.
    const url = window.location.href

    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url)
        if (!mountedRef.current) return
        // A second click may have started while this write was in flight; drop
        // any timer it scheduled so it cannot clear this newer "Copied" early.
        clearTimer()
        setFallbackUrl(null)
        setCopied(true)
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          if (!mountedRef.current) return
          setCopied(false)
        }, COPIED_TIMEOUT_MS)
        return
      } catch {
        // A refused write (permissions, insecure context) falls through.
      }
    }

    if (!mountedRef.current) return
    setCopied(false)
    setFallbackUrl(url)
  }

  return (
    <span className="copy-link">
      <button
        type="button"
        className="copy-link-button"
        onClick={copy}
        disabled={disabled}
      >
        Copy link
      </button>
      <span className="copy-link-status" role="status" aria-live="polite">
        {copied ? 'Copied' : ''}
      </span>
      {fallbackUrl !== null ? (
        <input
          ref={inputRef}
          className="copy-link-fallback"
          readOnly
          aria-label="Shareable link"
          value={fallbackUrl}
        />
      ) : null}
    </span>
  )
}
