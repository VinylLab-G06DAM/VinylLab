// @vitest-environment jsdom

import {cleanup, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {PublicSession, Reservation, Vinyl} from '../contracts'
import {DashboardPage} from './DashboardPage'
import {SettingsPage} from './SettingsPage'
import {installDesktopApiMock, runAnimationFramesImmediately, sampleOrder} from './test-desktop-api'
import {toIsoDate} from './reservation-utils'

const today = toIsoDate(new Date())

const reservation: Reservation = {
  id: 1, client_id: 7, service_id: 3, reservation_date: today, starts_at: '11:00:00', ends_at: '11:45:00', status: 'PENDING', notes: null,
}

const vinyl: Vinyl = {
  id: 1, name: 'Kind of Blue', author: 'Miles Davis', price: 25, stock: 0, is_active: true, genre: null, release_year: null,
  cover_url: null, description: null, label: null, rental_price: null, rental_days: 7, rental_available: true,
}

describe('DashboardPage', () => {
  beforeEach(runAnimationFramesImmediately)

  afterEach(() => {
    cleanup()
    window.sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  it('deriva los contadores de las APIs, enlaza a su origen y aísla los fallos por fuente', async () => {
    const api = installDesktopApiMock()
    api.reservations.list.mockResolvedValue({ok: true, data: [reservation, {...reservation, id: 2, status: 'CANCELLED'}]})
    api.vinyls.list.mockResolvedValue({ok: true, data: [vinyl, {...vinyl, id: 2, name: 'Blue Train', stock: 3}, {...vinyl, id: 3, is_active: false}]})
    api.orders.list.mockResolvedValue({ok: true, data: [sampleOrder, {...sampleOrder, id: 2, fulfillment_status: 'READY', payment_status: 'PAID'}, {...sampleOrder, id: 3, fulfillment_status: 'DELIVERED'}]})
    api.clients.list.mockResolvedValue({ok: false, error: {kind: 'network', message: 'offline'}})
    api.services.list.mockResolvedValue({ok: true, data: [{id: 3, name: 'Limpieza', description: '', price: 10, duration_minutes: 45, is_active: true}]})
    render(<DashboardPage username="admin" />)
    const user = userEvent.setup()

    const reservations = await screen.findByRole('region', {name: 'Reservas de hoy'})
    expect(api.reservations.list).toHaveBeenCalledWith({date: today})
    const activeLink = await within(reservations).findByRole('link', {name: /Activas\s*1\s*2 en total hoy/})
    expect(activeLink.getAttribute('href')).toBe('#/reservas')
    expect(within(reservations).getByText('Limpieza')).toBeTruthy()

    const orders = screen.getByRole('region', {name: 'Pedidos de discos'})
    expect(within(orders).getByRole('link', {name: /Por preparar\s*1/})).toBeTruthy()
    expect(within(orders).getByRole('link', {name: /Listos\s*1/})).toBeTruthy()
    await user.click(within(orders).getByRole('link', {name: /Cobro en tienda\s*1/}))
    expect(JSON.parse(window.sessionStorage.getItem('vinyllab.desktop.orders.filters') ?? '{}')).toMatchObject({fulfillment: 'open', payment: 'PENDING'})

    const discs = screen.getByRole('region', {name: 'Discos'})
    expect(within(discs).getByRole('link', {name: /Sin stock\s*1/})).toBeTruthy()
    expect(within(discs).getByRole('link', {name: 'Kind of Blue'}).getAttribute('href')).toBe('#/discos')

    const clients = screen.getByRole('region', {name: 'Clientes'})
    expect(within(clients).getByText('No disponible')).toBeTruthy()
    expect(within(clients).getByRole('button', {name: 'Reintentar'})).toBeTruthy()
    expect(screen.queryByText(/%/)).toBeNull()
  })
})

describe('SettingsPage', () => {
  afterEach(cleanup)

  it('audita los ajustes sin ofrecer ningún control que prometa guardar', () => {
    const session: PublicSession = {username: 'admin', expiresAt: Date.now() + 3600_000}
    render(<SettingsPage session={session} />)

    const audit = screen.getByRole('table')
    for (const area of ['Tienda', 'Horario de apertura', 'Reservas de servicios', 'Apariencia', 'Notificaciones']) {
      expect(within(audit).getByRole('rowheader', {name: new RegExp(`^${area}`)})).toBeTruthy()
    }
    expect(screen.queryAllByRole('textbox')).toHaveLength(0)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.queryAllByRole('combobox')).toHaveLength(0)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(within(audit).getByRole('link', {name: 'Ir a Servicios'}).getAttribute('href')).toBe('#/servicios')
  })
})
