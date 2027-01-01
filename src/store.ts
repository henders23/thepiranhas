// What's kept in the browser. Some pages aren't allowed to keep anything, so then it lasts until the tab's closed.
const spare = new Map<string, string>()
export const store = {
  get(key: string) {
    try {
      return localStorage.getItem(key) ?? spare.get(key) ?? null
    } catch {
      return spare.get(key) ?? null
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
      spare.delete(key)
    } catch {
      spare.set(key, value)
    }
  },
  remove(key: string) {
    spare.delete(key)
    try {
      localStorage.removeItem(key)
    } catch {}
  },
}
