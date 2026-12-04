import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'

export type LibraryGroup = {
  id: string
  label: string
  count: number
}

export type LibraryProps = {
  title: string
  groups: LibraryGroup[]
  activeGroup: string
  searchText: string
  onSearchChange: (text: string) => void
  onGroupChange: (id: string) => void
  onClose: () => void
  dialogRef?: RefObject<HTMLDialogElement | null>
  narrow?: boolean
  children: ReactNode
}

/**
 * Tracks the phone layout breakpoint without assuming `matchMedia` exists
 * (jsdom has none, and the `narrow` prop can override this in tests).
 */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 40rem)').matches,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(max-width: 40rem)')
    const update = () => setNarrow(mq.matches)
    update()
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', update)
    else mq.addListener?.(update)
    return () => {
      if (typeof mq.removeEventListener === 'function') mq.removeEventListener('change', update)
      else mq.removeListener?.(update)
    }
  }, [])
  return narrow
}

/**
 * The shared native `<dialog>` shell for every library: a titled modal with a
 * labelled search field, a group list and the caller's rows. `PersonaLibrary`
 * (and later the skill and trait libraries) supply the groups and rows; closing
 * always flows through the dialog's `close` event so focus goes back to the
 * control that opened it.
 */
export default function Library({
  title,
  groups,
  activeGroup,
  searchText,
  onSearchChange,
  onGroupChange,
  onClose,
  dialogRef,
  narrow,
  children,
}: LibraryProps) {
  const internalRef = useRef<HTMLDialogElement | null>(null)
  const ref = dialogRef ?? internalRef
  const titleId = useId()
  const searchId = useId()
  const detectedNarrow = useNarrow()
  const isNarrow = narrow ?? detectedNarrow

  // Keep the latest callback without re-running the mount effect (and without
  // showing the dialog a second time) when the parent re-renders.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const dialog = ref.current
    if (dialog === null) return
    if (!dialog.open) dialog.showModal()

    const handleClose = () => onCloseRef.current()
    dialog.addEventListener('close', handleClose)
    return () => dialog.removeEventListener('close', handleClose)
  }, [ref])

  function closeDialog() {
    const dialog = ref.current
    if (dialog !== null && dialog.open) dialog.close()
  }

  return (
    <dialog
      ref={ref}
      className="library-dialog"
      data-testid="library"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        closeDialog()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // A picker suggestion list handles its own Escape first.
        if (event.defaultPrevented) return
        event.preventDefault()
        closeDialog()
      }}
    >
      <div className="library-shell">
        <div className="library-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="library-close"
            onClick={closeDialog}
          >
            Close
          </button>
        </div>

        <div className="library-search">
          <label htmlFor={searchId}>Search</label>
          <input
            id={searchId}
            type="search"
            value={searchText}
            onChange={(event) => onSearchChange(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        <div className="library-body">
          {groups.length > 1 ? (
            isNarrow ? (
              <select
                className="library-group-select"
                data-testid="group-select"
                aria-label="Groups"
                value={activeGroup}
                onChange={(event) => onGroupChange(event.target.value)}
              >
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {`${group.label} (${group.count})`}
                  </option>
                ))}
              </select>
            ) : (
              <div className="library-groups" role="group" aria-label="Groups">
                {groups.map((group) => (
                  <button
                    key={group.id}
                    type="button"
                    className="library-group-button"
                    data-testid="group-button"
                    data-group-id={group.id}
                    data-count={group.count}
                    aria-pressed={group.id === activeGroup}
                    onClick={() => onGroupChange(group.id)}
                  >
                    <span className="library-group-label">{group.label}</span>{' '}
                    <span className="library-group-count">({group.count})</span>
                  </button>
                ))}
              </div>
            )
          ) : null}

          <div className="library-rows">{children}</div>
        </div>
      </div>
    </dialog>
  )
}
