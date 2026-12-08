import {useCallback, useRef, type ReactNode} from 'react'
import {BusyButton} from '../components/StateViews'
import {useModalFocus} from '../hooks/useModalFocus'

export type BadgeTone = 'active' | 'inactive' | 'out-of-stock' | 'locked' | 'danger' | 'neutral'

const badgeClasses: Record<BadgeTone, string> = {
  active: 'status-badge--active',
  inactive: 'status-badge--inactive',
  'out-of-stock': 'status-badge--danger',
  locked: 'status-badge--locked',
  danger: 'status-badge--danger',
  neutral: 'status-badge--neutral',
}

export function Badge({tone, children, description}: {tone: BadgeTone; children: ReactNode; description?: string}) {
  return (
    <span className={`status-badge ${badgeClasses[tone]}`} title={description}>
      <span>{children}</span>
      {description && <span className="sr-only">: {description}</span>}
    </span>
  )
}

export function BadgeList({children}: {children: ReactNode}) {
  return <span className="badge-list">{children}</span>
}

type DrawerProps = {
  id: string
  eyebrow: string
  title: string
  subtitle?: string
  closeLabel: string
  busy?: boolean
  wide?: boolean
  onClose: () => void
  children: ReactNode
}

export function Drawer({id, eyebrow, title, subtitle, closeLabel, busy = false, wide = false, onClose, children}: DrawerProps) {
  const panelRef = useRef<HTMLElement>(null)
  const close = useCallback(() => {
    if (!busy) onClose()
  }, [busy, onClose])
  useModalFocus(panelRef, close)

  return (
    <div className="client-overlay">
      <section
        className={`client-drawer${wide ? ' client-drawer--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        ref={panelRef}
      >
        <header className="client-drawer__header">
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h2 id={`${id}-title`}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="client-drawer__close" type="button" onClick={close} disabled={busy} aria-label={closeLabel} data-autofocus>
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

export function FormAlert({title, message, onRetry, retryLabel = 'Reintentar'}: {
  title: string
  message: string
  onRetry?: () => void
  retryLabel?: string
}) {
  return (
    <div className="form-alert" role="alert">
      <strong>{title}</strong>
      <span>{message}</span>
      {onRetry && <button className="form-alert__retry" type="button" onClick={onRetry}>{retryLabel}</button>}
    </div>
  )
}

type FieldProps = {
  id: string
  label: string
  optional?: boolean
  error?: string
  hint?: string
  children: (describedBy: string | undefined) => ReactNode
}

export function Field({id, label, optional = false, error, hint, children}: FieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className="catalog-field">
      <label htmlFor={id}>{label}{optional && <span> (opcional)</span>}</label>
      {children(describedBy)}
      {error
        ? <span className="field-error" id={`${id}-error`}>{error}</span>
        : hint && <span className="field-hint" id={`${id}-hint`}>{hint}</span>}
    </div>
  )
}

export type ConfirmAction = {
  label: string
  busyLabel: string
  tone: 'primary' | 'secondary'
  onClick: () => void
}

type ConfirmDialogProps = {
  id: string
  title: string
  description: string
  busy: boolean
  error?: string
  cancelLabel: string
  actions: ConfirmAction[]
  onCancel: () => void
}

export function ConfirmDialog({id, title, description, busy, error, cancelLabel, actions, onCancel}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLElement>(null)
  const close = useCallback(() => {
    if (!busy) onCancel()
  }, [busy, onCancel])
  useModalFocus(dialogRef, close)

  return (
    <div className="client-overlay client-overlay--confirm">
      <section
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        ref={dialogRef}
      >
        <span className="confirm-dialog__mark" aria-hidden="true">!</span>
        <h2 id={`${id}-title`}>{title}</h2>
        <p id={`${id}-description`}>{description}</p>
        {error && <FormAlert title="No se pudo completar la operación" message={error} />}
        <div className="confirm-dialog__actions">
          <button className="button button--secondary" type="button" onClick={close} disabled={busy} data-autofocus>{cancelLabel}</button>
          {actions.map((action) => (
            <BusyButton
              key={action.label}
              className={`button button--${action.tone}`}
              type="button"
              busy={busy}
              busyLabel={action.busyLabel}
              onClick={action.onClick}
            >
              {action.label}
            </BusyButton>
          ))}
        </div>
      </section>
    </div>
  )
}
