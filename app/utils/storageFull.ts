export const isStorageFull = (error: unknown) => error instanceof DOMException && error.name === 'QuotaExceededError'
