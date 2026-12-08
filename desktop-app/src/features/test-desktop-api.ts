import {vi} from 'vitest'
import type {DesktopApi} from '../contracts'

type MockedGroup<T> = {[K in keyof T]: ReturnType<typeof vi.fn>}

export type DesktopApiMock = {
  [K in keyof DesktopApi]: MockedGroup<DesktopApi[K]>
}

export function installDesktopApiMock(): DesktopApiMock {
  const mock: DesktopApiMock = {
    session: {get: vi.fn(), login: vi.fn(), logout: vi.fn(), onEnded: vi.fn()},
    clients: {list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn()},
    vinyls: {list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn()},
    services: {list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), deactivate: vi.fn(), remove: vi.fn()},
    reservations: {list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn()},
  }
  vi.stubGlobal('desktopApi', mock as unknown as DesktopApi)
  return mock
}

export function runAnimationFramesImmediately() {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0)
    return 1
  })
}
