// @vitest-environment jsdom

import {cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {Vinyl} from '../contracts'
import {VinylsPage} from './VinylsPage'
import {installDesktopApiMock, runAnimationFramesImmediately} from './test-desktop-api'

const vinyl: Vinyl = {
  id: 5, name: 'Kind of Blue', author: 'Miles Davis', price: 25, stock: 0, is_active: true,
  genre: 'Jazz', release_year: 1959, cover_url: null, description: null, label: null,
  rental_price: null, rental_days: 7, rental_available: true,
}

function renderPage() {
  return render(<VinylsPage query="" onQueryChange={vi.fn()} />)
}

describe('VinylsPage', () => {
  beforeEach(runAnimationFramesImmediately)

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('reintenta la carga tras un fallo y diferencia activo, inactivo y sin stock', async () => {
    const api = installDesktopApiMock()
    api.vinyls.list
      .mockResolvedValueOnce({ok: false, error: {kind: 'network', message: 'offline'}})
      .mockResolvedValueOnce({ok: true, data: [vinyl, {...vinyl, id: 6, name: 'Blue Train', stock: 2, is_active: false}]})
    renderPage()

    expect(await screen.findByText('No se pudieron cargar los discos')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', {name: 'Reintentar'}))
    const firstRow = (await screen.findByRole('button', {name: /^Kind of Blue/})).closest('tr') as HTMLElement
    expect(within(firstRow).getByText('Activo')).toBeTruthy()
    expect(within(firstRow).getByText('Sin stock')).toBeTruthy()
    const secondRow = screen.getByRole('button', {name: /^Blue Train/}).closest('tr') as HTMLElement
    expect(within(secondRow).getByText('Inactivo')).toBeTruthy()
    expect(within(secondRow).queryByText('Sin stock')).toBeNull()

    await userEvent.selectOptions(screen.getByLabelText('Stock'), 'out-of-stock')
    expect(screen.queryByRole('button', {name: /^Blue Train/})).toBeNull()
  })

  it('conserva el formulario ante 400 y reintenta tras un fallo de red', async () => {
    const api = installDesktopApiMock()
    api.vinyls.list.mockResolvedValue({ok: true, data: []})
    api.vinyls.create
      .mockResolvedValueOnce({ok: false, error: {kind: 'http', status: 400, message: 'La API rechazó los datos enviados.'}})
      .mockResolvedValueOnce({ok: false, error: {kind: 'network', message: 'offline'}})
      .mockResolvedValueOnce({ok: true, data: {...vinyl, id: 9, name: 'Nuevo', stock: 4}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: /Nuevo disco/}))
    await user.type(screen.getByLabelText('Título'), 'Nuevo')
    await user.type(screen.getByLabelText('Artista'), 'Grupo')
    await user.type(screen.getByLabelText('Precio (€)'), '19,90')
    await user.clear(screen.getByLabelText('Stock (unidades)'))
    await user.type(screen.getByLabelText('Stock (unidades)'), '-2')
    await user.click(screen.getByRole('button', {name: 'Crear disco'}))
    expect(screen.getByText(/stock debe ser un número entero/)).toBeTruthy()
    expect(api.vinyls.create).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Stock (unidades)'))
    await user.type(screen.getByLabelText('Stock (unidades)'), '4')
    await user.click(screen.getByRole('button', {name: 'Crear disco'}))
    expect(await screen.findByText(/Revisa los campos enviados/)).toBeTruthy()
    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Nuevo')

    await user.click(screen.getByRole('button', {name: 'Crear disco'}))
    await user.click(await screen.findByRole('button', {name: 'Reintentar envío'}))
    expect(await screen.findByRole('heading', {name: 'Nuevo'})).toBeTruthy()
    expect(api.vinyls.create).toHaveBeenCalledTimes(3)
    expect(api.vinyls.create).toHaveBeenLastCalledWith(expect.objectContaining({price: 19.9, stock: 4}))
  })

  it('desactiva con PUT sobre la copia vigente del servidor', async () => {
    const api = installDesktopApiMock()
    api.vinyls.list.mockResolvedValue({ok: true, data: [vinyl]})
    const serverCopy = {...vinyl, stock: 8}
    api.vinyls.get.mockResolvedValue({ok: true, data: serverCopy})
    api.vinyls.update.mockResolvedValue({ok: true, data: {...serverCopy, is_active: false}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: `Desactivar ${vinyl.name}`}))
    await user.click(screen.getByRole('button', {name: 'Desactivar disco'}))
    await waitFor(() => expect(screen.getByText('Inactivo')).toBeTruthy())
    const expected: Record<string, unknown> = {...serverCopy, is_active: false, expected_stock: serverCopy.stock}
    delete expected.id
    expect(api.vinyls.update).toHaveBeenCalledWith(vinyl.id, expected)
  })

  it('marca como no eliminable tras un 409 y ofrece desactivarlo', async () => {
    const api = installDesktopApiMock()
    api.vinyls.list.mockResolvedValue({ok: true, data: [vinyl]})
    api.vinyls.remove.mockResolvedValue({ok: false, error: {kind: 'http', status: 409, message: 'Conflict'}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: `Eliminar ${vinyl.name}`}))
    await user.click(screen.getByRole('button', {name: 'Eliminar definitivamente'}))

    const dialog = await screen.findByRole('alertdialog', {name: `No se puede eliminar ${vinyl.name}`})
    expect(within(dialog).getByText(/Desactívalo para ocultarlo/)).toBeTruthy()
    expect(within(dialog).queryByRole('button', {name: 'Eliminar definitivamente'})).toBeNull()
    expect(within(dialog).getByRole('button', {name: 'Desactivar en su lugar'})).toBeTruthy()
    await user.click(within(dialog).getByRole('button', {name: 'Cerrar'}))
    expect(screen.getByText('No eliminable')).toBeTruthy()
  })
})
