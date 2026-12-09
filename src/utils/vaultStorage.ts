const SESSION_TOKEN_KEY = 'np_gaming_session_token';
const LAST_IDENTIFIER_KEY = 'np_gaming_last_identifier';
const ACTIVE_VAULT_KEY = 'np_gaming_vault_active_v1';
const VAULT_MAP_KEY = 'np_gaming_vault_map_v1';
const IDB_NAME = 'np_gaming_persistent_db';
const IDB_STORE = 'vault_kv';

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB errors
  } finally {
    db.close();
  }
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openVaultDb();
  if (!db) return null;
  try {
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

function normalizeIdKey(val: string): string {
  return String(val || '').trim().toLowerCase();
}

export function saveSealedVault(
  sealedVault: string | undefined | null,
  identifiers: Array<string | undefined | null> = []
): void {
  if (!sealedVault || typeof sealedVault !== 'string') return;
  try {
    localStorage.setItem(ACTIVE_VAULT_KEY, sealedVault);
    const rawMap = localStorage.getItem(VAULT_MAP_KEY);
    const map: Record<string, string> = rawMap ? JSON.parse(rawMap) : {};
    for (const id of identifiers) {
      const clean = normalizeIdKey(id || '');
      if (clean) {
        map[clean] = sealedVault;
      }
    }
    const keys = Object.keys(map);
    if (keys.length > 10) {
      for (const oldKey of keys.slice(0, keys.length - 10)) {
        delete map[oldKey];
      }
    }
    const serializedMap = JSON.stringify(map);
    localStorage.setItem(VAULT_MAP_KEY, serializedMap);
    void idbSet(ACTIVE_VAULT_KEY, sealedVault);
    void idbSet(VAULT_MAP_KEY, serializedMap);
  } catch {
    // Ignore storage quota errors
  }
}

export async function getActiveSealedVault(): Promise<string | null> {
  try {
    const lsVal = localStorage.getItem(ACTIVE_VAULT_KEY);
    if (lsVal) return lsVal;
  } catch {
    // ignore
  }
  return idbGet(ACTIVE_VAULT_KEY);
}

export async function getAllSealedVaults(preferredIdentifier?: string): Promise<string[]> {
  const collected = new Set<string>();
  const cleanPref = normalizeIdKey(preferredIdentifier || '');

  const ingestMap = (rawMap: string | null) => {
    if (!rawMap) return;
    try {
      const parsed = JSON.parse(rawMap) as Record<string, unknown>;
      if (cleanPref && typeof parsed[cleanPref] === 'string') {
        collected.add(parsed[cleanPref] as string);
      }
      for (const val of Object.values(parsed)) {
        if (typeof val === 'string' && val.startsWith('v1.')) {
          collected.add(val);
        }
      }
    } catch {
      // ignore malformed map
    }
  };

  try {
    ingestMap(localStorage.getItem(VAULT_MAP_KEY));
    const active = localStorage.getItem(ACTIVE_VAULT_KEY);
    if (active) collected.add(active);
  } catch {
    // ignore
  }

  const [idbMap, idbActive] = await Promise.all([
    idbGet(VAULT_MAP_KEY),
    idbGet(ACTIVE_VAULT_KEY),
  ]);
  ingestMap(idbMap);
  if (idbActive) collected.add(idbActive);

  return Array.from(collected).slice(0, 6);
}

const CACHED_USER_KEY = 'np_gaming_cached_user_v1';
const PERMISSIONS_CONSENT_KEY = 'np_gaming_permissions_granted_v1';

async function idbDelete(key: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB errors
  } finally {
    db.close();
  }
}

export function getSavedSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function getSavedSessionTokenAsync(): Promise<string | null> {
  const syncVal = getSavedSessionToken();
  if (syncVal) return syncVal;
  const idbVal = await idbGet(SESSION_TOKEN_KEY);
  if (idbVal) {
    try {
      localStorage.setItem(SESSION_TOKEN_KEY, idbVal);
    } catch {
      // ignore
    }
  }
  return idbVal;
}

export function saveSessionCredentials(token: string, identifier?: string): void {
  try {
    localStorage.setItem(SESSION_TOKEN_KEY, token);
    if (identifier) {
      localStorage.setItem(LAST_IDENTIFIER_KEY, identifier);
    }
    void idbSet(SESSION_TOKEN_KEY, token);
    if (identifier) {
      void idbSet(LAST_IDENTIFIER_KEY, identifier);
    }
  } catch {
    // ignore
  }
}

export function saveCachedUserSnapshot(userJson: string): void {
  try {
    localStorage.setItem(CACHED_USER_KEY, userJson);
    void idbSet(CACHED_USER_KEY, userJson);
  } catch {
    // ignore
  }
}

export async function getCachedUserSnapshot(): Promise<string | null> {
  try {
    const lsVal = localStorage.getItem(CACHED_USER_KEY);
    if (lsVal) return lsVal;
  } catch {
    // ignore
  }
  return idbGet(CACHED_USER_KEY);
}

export function savePermissionsGrantFlags(flags: Record<string, boolean>): void {
  try {
    const serialized = JSON.stringify(flags);
    localStorage.setItem(PERMISSIONS_CONSENT_KEY, serialized);
    void idbSet(PERMISSIONS_CONSENT_KEY, serialized);
  } catch {
    // ignore
  }
}

export function getPermissionsGrantFlags(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(PERMISSIONS_CONSENT_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function clearSessionTokenOnly(): void {
  try {
    localStorage.removeItem(SESSION_TOKEN_KEY);
    localStorage.removeItem(CACHED_USER_KEY);
  } catch {
    // ignore
  }
  void idbDelete(SESSION_TOKEN_KEY);
  void idbDelete(CACHED_USER_KEY);
}
