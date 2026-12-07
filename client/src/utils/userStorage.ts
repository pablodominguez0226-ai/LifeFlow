/**
 * Utilidad de Aislamiento de Storage por Usuario para LifeFlow
 * Garantiza que cada usuario tenga claves independientes en localStorage
 * y erradica cualquier fuga de datos entre cuentas o dispositivos.
 */

export function getCurrentUserId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('lifeflow_user');
    if (raw) {
      const u = JSON.parse(raw);
      return u?.id || null;
    }
  } catch {
    // ignore
  }
  return null;
}

export function getUserStorageKey(suffix: string, userId?: string | null): string {
  const uid = userId || getCurrentUserId();
  if (uid) {
    return `lifeflow_${uid}_${suffix}`;
  }
  return `lifeflow_anon_${suffix}`;
}

export function cleanStorageExceptUser(currentUserId?: string | null): void {
  if (typeof window === 'undefined') return;
  const keepKeys = ['lifeflow_token', 'lifeflow_user'];
  const userPrefix = currentUserId ? `lifeflow_${currentUserId}_` : null;

  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (keepKeys.includes(key)) continue;

    if (key.startsWith('lifeflow_')) {
      if (!userPrefix || !key.startsWith(userPrefix)) {
        localStorage.removeItem(key);
      }
    }
  }
}

export function clearAllUserStorage(): void {
  if (typeof window === 'undefined') return;
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key && key.startsWith('lifeflow_')) {
      localStorage.removeItem(key);
    }
  }
}
