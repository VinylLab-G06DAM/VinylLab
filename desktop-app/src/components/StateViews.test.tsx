// @vitest-environment jsdom

import {cleanup, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {BusyButton, EmptyState, ErrorState, LoadingState, SuccessState} from './StateViews'

describe('StateViews', () => {
  afterEach(cleanup)

  it('Loading anuncia la carga sin interrumpir y marca la región como ocupada', () => {
    render(<LoadingState title="Cargando clientes" description="Consultando la API." />)
    const region = screen.getByRole('heading', {name: 'Cargando clientes'}).closest('section') as HTMLElement
    expect(region.getAttribute('aria-live')).toBe('polite')
    expect(region.getAttribute('aria-busy')).toBe('true')
  })

  it('Empty muestra el motivo sin rol de alerta', () => {
    render(<EmptyState title="Todavía no hay clientes" description="Crea el primero." />)
    expect(screen.getByRole('heading', {name: 'Todavía no hay clientes'})).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('Error se anuncia como alerta y ofrece reintento solo si existe', async () => {
    const onRetry = vi.fn()
    const {rerender} = render(<ErrorState title="No se pudo cargar" description="La API respondió con el estado 500." onRetry={onRetry} />)
    expect(screen.getByRole('alert').textContent).toContain('estado 500')
    await userEvent.click(screen.getByRole('button', {name: 'Reintentar'}))
    expect(onRetry).toHaveBeenCalledTimes(1)
    rerender(<ErrorState title="No configurada" description="Falta la URL." />)
    expect(screen.queryByRole('button', {name: 'Reintentar'})).toBeNull()
  })

  it('Success anuncia el resultado y muestra el contenido', () => {
    render(<SuccessState announcement="3 clientes visibles."><p>Tabla</p></SuccessState>)
    expect(screen.getByRole('status').textContent).toBe('3 clientes visibles.')
    expect(screen.getByText('Tabla')).toBeTruthy()
  })

  it('BusyButton bloquea el envío, expone aria-busy y cambia la etiqueta', async () => {
    const onClick = vi.fn()
    const {rerender} = render(<BusyButton busy={false} busyLabel="Guardando…" onClick={onClick}>Guardar</BusyButton>)
    await userEvent.click(screen.getByRole('button', {name: 'Guardar'}))
    expect(onClick).toHaveBeenCalledTimes(1)

    rerender(<BusyButton busy busyLabel="Guardando…" onClick={onClick}>Guardar</BusyButton>)
    const button = screen.getByRole('button', {name: 'Guardando…'}) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
