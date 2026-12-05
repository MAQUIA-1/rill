export interface ScaleSample {
  readonly receivedAtMs: number
  readonly weightG: number
  readonly flowGps?: number
  readonly deviceElapsedMs?: number
  readonly overload: boolean
}

export interface ScaleCapabilities {
  tare: boolean
  flow: boolean
  timer: boolean
  battery: boolean
}

export interface ScaleStatus {
  kind: 'unsupported' | 'disconnected' | 'connecting' | 'ready' | 'stale' | 'error'
  name?: string
  model?: string
  firmware?: string
  manufacturer?: string
  batteryPercent?: number
  message?: string
}

export const scaleIsConnected = (status: ScaleStatus) => status.kind === 'ready' || status.kind === 'stale'

export interface ScaleDriver {
  readonly id: string
  readonly capabilities: ScaleCapabilities
  connect(): Promise<void>
  disconnect(): Promise<void>
  tare(): Promise<void>
  subscribe(listener: (sample: ScaleSample) => void): () => void
  subscribeStatus(listener: (status: ScaleStatus) => void): () => void
  sessionArmed?(atMs: number): void
  sessionStarted?(atMs: number): void
  sessionEnded?(): void
}

export function channel<T>() {
  const listeners = new Set<(value: T) => void>()
  return {
    emit(value: T) { for (const listener of listeners) listener(value) },
    subscribe(listener: (value: T) => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
