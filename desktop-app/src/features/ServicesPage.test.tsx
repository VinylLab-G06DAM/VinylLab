// @vitest-environment jsdom

import {cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {Reservation, Service} from '../contracts'
import {ServicesPage} from './ServicesPage'
import {installDesktopApiMock, runAnimationFramesImmediately} from './test-desktop-api'

const booked: Service = {id: 1, name: 'Limpieza', description: 'Lavado', price: 10, duration_minutes: 30, is_active: true}
const free: Service = {id: 2, name: 'Audición', description: '', price: 0, duration_minutes: 60, is_active: true}

const reservation: Reservation = {
  id: 10, client_id: 3, service_id: booked.id, reservation_date: '2026-12-10',
  starts_at: '10:00:00', ends_at: '10:30:00', status: 'CANCELLED', notes: null,
}

function renderPage() {
  return render(<ServicesPage query="" onQueryChange={vi.fn()} />)
}

describe('ServicesPage', () => {
  beforeEach(runAnimationFramesImmediately)

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('muestra el vacío y crea un servicio', async () => {
    const api = installDesktopApiMock()
    api.services.list.mockResolvedValue({ok: true, data: []})
    api.reservations.list.mockResolvedValue({ok: true, data: []})
    api.services.create.mockResolvedValue({ok: true, data: free})
    renderPage()
    const user = userEvent.setup()

    expect(await screen.findByText('Todavía no hay servicios')).toBeTruthy()
    await user.click(screen.getByRole('button', {name: /Nuevo servicio/}))
    await user.type(screen.getByLabelText('Nombre'), free.name)
    await user.type(screen.getByLabelText('Precio (€)'), '0')
    await user.type(screen.getByLabelText('Duración (minutos)'), '60')
    await user.click(screen.getByRole('button', {name: 'Crear servicio'}))
    expect(await screen.findByRole('heading', {name: free.name})).toBeTruthy()
    expect(api.services.create).toHaveBeenCalledWith({name: free.name, description: '', price: 0, duration_minutes: 60, is_active: true})
  })

  it('marca como no eliminable un servicio con reservas y solo ofrece desactivarlo con PATCH', async () => {
    const api = installDesktopApiMock()
    api.services.list.mockResolvedValue({ok: true, data: [booked, free]})
    api.reservations.list.mockResolvedValue({ok: true, data: [reservation]})
    api.services.deactivate.mockResolvedValue({ok: true, data: {...booked, is_active: false}})
    renderPage()
    const user = userEvent.setup()

    const bookedRow = (await screen.findByRole('button', {name: /^Limpieza/})).closest('tr') as HTMLElement
    expect(within(bookedRow).getByText('No eliminable')).toBeTruthy()
    const freeRow = screen.getByRole('button', {name: /^Audición/}).closest('tr') as HTMLElement
    expect(within(freeRow).queryByText('No eliminable')).toBeNull()

    await user.click(within(bookedRow).getByRole('button', {name: `Eliminar ${booked.name}`}))
    const dialog = screen.getByRole('alertdialog', {name: `No se puede eliminar ${booked.name}`})
    expect(within(dialog).getByText(/tiene reservas asociadas/)).toBeTruthy()
    expect(within(dialog).queryByRole('button', {name: 'Eliminar definitivamente'})).toBeNull()
    await user.click(within(dialog).getByRole('button', {name: 'Desactivar en su lugar'}))

    await waitFor(() => expect(within(bookedRow).getByText('Inactivo')).toBeTruthy())
    expect(api.services.deactivate).toHaveBeenCalledWith(booked.id)
    expect(api.services.remove).not.toHaveBeenCalled()
  })

  it('convierte un 409 inesperado al eliminar en el estado no eliminable', async () => {
    const api = installDesktopApiMock()
    api.services.list.mockResolvedValue({ok: true, data: [free]})
    api.reservations.list.mockResolvedValue({ok: false, error: {kind: 'network', message: 'offline'}})
    api.services.remove.mockResolvedValue({ok: false, error: {kind: 'http', status: 409, message: 'Conflict'}})
    renderPage()
    const user = userEvent.setup()

    expect(await screen.findByText(/No se pudo comprobar qué servicios tienen reservas/)).toBeTruthy()
    await user.click(screen.getByRole('button', {name: `Eliminar ${free.name}`}))
    await user.click(screen.getByRole('button', {name: 'Eliminar definitivamente'}))
    expect(await screen.findByRole('alertdialog', {name: `No se puede eliminar ${free.name}`})).toBeTruthy()
    expect(screen.getByRole('button', {name: 'Desactivar en su lugar'})).toBeTruthy()
  })

  it('elimina un servicio sin reservas y conserva la edición ante un 409', async () => {
    const api = installDesktopApiMock()
    api.services.list.mockResolvedValue({ok: true, data: [free]})
    api.reservations.list.mockResolvedValue({ok: true, data: []})
    api.services.update.mockResolvedValue({ok: false, error: {kind: 'http', status: 409, message: 'Conflict'}})
    api.services.remove.mockResolvedValue({ok: true, data: {message: 'Service deleted', service: free}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: `Editar ${free.name}`}))
    const name = screen.getByLabelText('Nombre')
    await user.clear(name)
    await user.type(name, 'Audición guiada')
    await user.click(screen.getByRole('button', {name: 'Guardar cambios'}))
    expect(await screen.findByText('No se pudo guardar')).toBeTruthy()
    expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Audición guiada')
    await user.click(screen.getByRole('button', {name: 'Cancelar'}))

    await user.click(screen.getByRole('button', {name: `Eliminar ${free.name}`}))
    await user.click(screen.getByRole('button', {name: 'Eliminar definitivamente'}))
    expect(await screen.findByText('Todavía no hay servicios')).toBeTruthy()
    expect(api.services.remove).toHaveBeenCalledWith(free.id)
  })
})
