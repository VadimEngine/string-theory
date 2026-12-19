import { useState, useEffect } from 'react'

// localStorage can throw — on read if the stored value is corrupt, on write in
// private browsing or when the quota is full. Neither should take the app
// down, so both directions fail soft.
function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

// useState that survives a reload. `validate` turns whatever was stored
// (undefined if nothing, or anything at all if the data is old or corrupt)
// into a usable value, falling back to a default.
export function usePersistedState<T>(key: string, validate: (stored: unknown) => T) {
  const [value, setValue] = useState<T>(() => validate(read(key)))
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage unavailable — the value just won't persist */
    }
  }, [key, value])
  return [value, setValue] as const
}

// Validator for a value that must be one of a fixed set of strings.
export function oneOf<T extends string>(options: readonly T[], fallback: T) {
  return (stored: unknown): T =>
    typeof stored === 'string' && (options as readonly string[]).includes(stored) ? (stored as T) : fallback
}
