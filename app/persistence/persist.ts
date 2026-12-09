/**
 * Asks the browser not to evict the app's storage (docs/DESIGN.md §5.6). Firefox shows a prompt for it,
 * so call this only right after something the person did, never on load.
 */
export async function requestPersistence(): Promise<boolean> {
  try {
    const storage = navigator.storage
    if (!storage?.persist) return false
    return (await storage.persisted()) || (await storage.persist())
  }
  catch {
    return false
  }
}
