// Only UI preferences live in the browser. A managed classroom browser can deny
// storage access without affecting the teacher service's per-class archive.
export function preference(key: 'group' | 'sound' | 'motion', value?: string) {
  try {
    if (value === undefined) return localStorage.getItem('spark.' + key)
    localStorage.setItem('spark.' + key, value)
  } catch { /* Keep the default or the current in-memory choice. */ }
  return null
}
