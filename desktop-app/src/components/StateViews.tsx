import type {ButtonHTMLAttributes, PropsWithChildren, ReactNode} from 'react'

type StateViewProps = {
  title: string
  description: string
  compact?: boolean
}

export function LoadingState({title, description, compact = false}: StateViewProps) {
  return (
    <section className={`state-view${compact ? ' state-view--compact' : ''}`} aria-live="polite" aria-busy="true">
      <span className="state-view__spinner" aria-hidden="true" />
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </section>
  )
}

export function EmptyState({title, description}: StateViewProps) {
  return (
    <section className="state-view">
      <span className="state-view__symbol" aria-hidden="true">○</span>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </section>
  )
}

type ErrorStateProps = StateViewProps & {
  onRetry?: () => void
}

export function ErrorState({title, description, onRetry}: ErrorStateProps) {
  return (
    <section className="state-view state-view--error" role="alert">
      <span className="state-view__symbol" aria-hidden="true">!</span>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
        {onRetry && <button className="button button--secondary" type="button" onClick={onRetry}>Reintentar</button>}
      </div>
    </section>
  )
}

export function SuccessState({children, announcement}: PropsWithChildren<{announcement: string}>) {
  return (
    <>
      <p className="sr-only" role="status">{announcement}</p>
      {children}
    </>
  )
}

type BusyButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  busy: boolean
  busyLabel: string
  children: ReactNode
}

export function BusyButton({busy, busyLabel, children, disabled, ...props}: BusyButtonProps) {
  return (
    <button {...props} disabled={disabled || busy} aria-busy={busy}>
      {busy && <span className="button__spinner" aria-hidden="true" />}
      <span>{busy ? busyLabel : children}</span>
    </button>
  )
}
