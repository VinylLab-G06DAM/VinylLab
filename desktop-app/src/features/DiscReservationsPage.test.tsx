// @vitest-environment jsdom

import {cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {Client, Order} from '../contracts'
import {DiscReservationsPage} from './DiscReservationsPage'
import {installDesktopApiMock, runAnimationFramesImmediately, sampleOrder, type DesktopApiMock} from './test-desktop-api'

const client: Client = {id: 7, name: 'Ana Ruiz', email: 'ana@example.test', phone: null, avatar: null, is_active: true}
const readyUnpaid: Order = {...sampleOrder, fulfillment_status: 'READY'}
const delivered: Order = {...sampleOrder, id: 2, fulfillment_status: 'DELIVERED', payment_status: 'PAID', paid_at: '2026-12-02T09:00:00Z'}

function setup(orders: Order[]): DesktopApiMock {
  const api = installDesktopApiMock()
  api.orders.list.mockResolvedValue({ok: true, data: orders})
  api.clients.list.mockResolvedValue({ok: true, data: [client]})
  return api
}

function renderPage() {
  return render(<DiscReservationsPage query="" onQueryChange={vi.fn()} />)
}

describe('DiscReservationsPage', () => {
  beforeEach(runAnimationFramesImmediately)

  afterEach(() => {
    cleanup()
    window.sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  it('lista cliente, disco, fechas y estado reales y filtra los pedidos cerrados', async () => {
    setup([readyUnpaid, delivered])
    renderPage()
    const user = userEvent.setup()

    const table = await screen.findByRole('table')
    expect(within(table).getByText('Ana Ruiz')).toBeTruthy()
    expect(within(table).getByText(/Kind of Blue · 2 uds\./)).toBeTruthy()
    expect(within(table).getByText('Listo')).toBeTruthy()
    expect(within(table).queryByText('#2')).toBeNull()

    await user.selectOptions(screen.getByLabelText('Filtrar por preparación'), 'all')
    expect(within(screen.getByRole('table')).getByText('Entregado')).toBeTruthy()
    expect(screen.getByText('Alquileres sin contrato administrativo')).toBeTruthy()
  })

  it('bloquea la entrega sin pago y registra el pago con la copia vigente', async () => {
    const api = setup([readyUnpaid])
    api.orders.get.mockResolvedValue({ok: true, data: readyUnpaid})
    api.orders.updatePayment.mockResolvedValue({ok: true, data: {...readyUnpaid, payment_status: 'PAID'}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: 'Ver pedido #1'}))
    const drawer = await screen.findByRole('dialog', {name: 'Detalle del pedido'})
    const deliver = await within(drawer).findByRole('button', {name: 'Marcar entregado'})
    expect((deliver as HTMLButtonElement).disabled).toBe(true)
    expect(within(drawer).getByText(/exige registrar el pago/)).toBeTruthy()

    await user.click(within(drawer).getByRole('button', {name: 'Registrar pago en tienda'}))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: 'Registrar pago en tienda'}))
    await waitFor(() => expect(api.orders.updatePayment).toHaveBeenCalledWith(1, 'PAID'))
    const updated = await screen.findByRole('dialog', {name: 'Detalle del pedido'})
    expect((within(updated).getByRole('button', {name: 'Marcar entregado'}) as HTMLButtonElement).disabled).toBe(false)
    expect(within(updated).queryByRole('button', {name: 'Registrar pago en tienda'})).toBeNull()
  })

  it('no sobrescribe un cambio concurrente y no ofrece acciones en pedidos online pagados por Stripe', async () => {
    const api = setup([sampleOrder])
    api.orders.get
      .mockResolvedValueOnce({ok: true, data: sampleOrder})
      .mockResolvedValueOnce({ok: true, data: {...sampleOrder, fulfillment_status: 'READY'}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: 'Ver pedido #1'}))
    await user.click(await screen.findByRole('button', {name: 'Empezar preparación'}))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: 'Empezar preparación'}))
    expect(await screen.findByText(/cambió en otra sesión/)).toBeTruthy()
    expect(api.orders.updateFulfillment).not.toHaveBeenCalled()
    expect(within(screen.getByRole('alertdialog')).queryByRole('button', {name: 'Empezar preparación'})).toBeNull()
  })

  it('muestra la falta de configuración de la API de pedidos sin reintento inútil', async () => {
    const api = installDesktopApiMock()
    api.orders.list.mockResolvedValue({ok: false, error: {kind: 'configuration', message: 'Define VINYLLAB_DESKTOP_ORDERS_API_URL'}})
    api.clients.list.mockResolvedValue({ok: true, data: []})
    renderPage()

    expect(await screen.findByText('API de pedidos no configurada')).toBeTruthy()
    expect(screen.queryByRole('button', {name: 'Reintentar'})).toBeNull()
  })
})
