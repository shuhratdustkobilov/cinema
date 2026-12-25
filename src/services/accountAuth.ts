export interface ShuhartAccount {
  id: string;
  username: string;
}

let adult = false;
let grant = "";
let grantTimeout: number | undefined;
export function hasPrivateLibrary() { return adult && !!grant; }
export async function movieRequest(suffix: string, init: RequestInit = {}) {
  if (!hasPrivateLibrary()) throw new Error("Unlock Adult Profile");
  const current = grant;
  const response = await fetch("/api/auth/private-movies" + suffix, {
    ...init, headers: {"X-Movie-Grant":current}, cache:"no-store", credentials:"same-origin"
  });
  if (grant !== current) throw new Error("Profile locked");
  if (response.status === 401 || response.status === 403) selectStandardProfile();
  if (!response.ok) throw new Error("Movie request failed");
  return response;
}
function clearGrant() {
  window.clearTimeout(grantTimeout);
  if (grant) void fetch("/api/auth/private-movies", {
    method:"DELETE", headers:{"X-Movie-Grant":grant}, keepalive:true
  }).catch(()=>{});
  grant = "";
}
export function isAdultProfile() { return adult; }
export function selectStandardProfile() {
  clearGrant();
  adult = false;
  window.dispatchEvent(new Event("shuhart:library-scope-changed"));
  window.dispatchEvent(new Event("vplay_history_updated"));
}

export async function adultProfileRequest(user: ShuhartAccount, action: "status" | "setup" | "unlock", pin?: string, password?: string) {
  const epoch = accountEpoch;
  const passwordKey = action === "setup" && password
    ? await derivePasswordKey(password, await getPasswordSalt(user.username)) : undefined;
  const response = await fetch("/api/auth/adult-profile", {
    method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,id:user.id,pin,passwordKey})
  });
  if (!response.ok) throw new Error(String(response.status));
  const data = await response.json();
  if (epoch !== accountEpoch || activeAccount?.id !== user.id) throw new Error("401");
  if (action === "status" && typeof data.configured === "boolean") return data.configured as boolean;
  if (action === "status" || data.unlocked !== true || data.id !== user.id) throw new Error("401");
  clearGrant();
  grant = typeof data.movieGrant === "string" ? data.movieGrant : "";
  if (grant) grantTimeout = window.setTimeout(selectStandardProfile, 7200000);
  adult = true;
  window.dispatchEvent(new Event("shuhart:library-scope-changed"));
  window.dispatchEvent(new Event("vplay_history_updated"));
  return true;
}

let activeAccount: ShuhartAccount | null = null;
let accountEpoch = 0;
let accountResolved = false;
export function isAccountResolved(): boolean { return accountResolved; }
export function accountStorageKey(key: string): string | null {
  return activeAccount ? key + ":" + encodeURIComponent(activeAccount.id) + (adult ? ":adult" : "") : null;
}
function setActiveAccount(account: ShuhartAccount | null) {
  const firstResolution = !accountResolved;
  accountResolved = true;
  if (!firstResolution && activeAccount?.id === account?.id) return;
  clearGrant();
  adult = false;
  activeAccount = account;
  window.dispatchEvent(new Event("shuhart:library-scope-changed"));
  window.dispatchEvent(new Event("vplay_history_updated"));
}
export function readAccountStorage(key: string): string | null {
  const scoped = accountStorageKey(key);
  return scoped ? localStorage.getItem(scoped) : null;
}
export function writeAccountStorage(key: string, value: string): void {
  const scoped = accountStorageKey(key);
  if (scoped) localStorage.setItem(scoped, value);
}
interface AuthResponse {
  authenticated?: boolean;
  user?: ShuhartAccount;
  error?: string;
  salt?: string;
}

async function readResponse<T>(response: Response): Promise<T> {
  const raw = await response.text();
  let data: AuthResponse = {};
  try {
    data = raw ? (JSON.parse(raw) as AuthResponse) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    const fallback = raw
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
    throw new Error(
      data.error ||
        `Server HTTP ${response.status}${fallback ? `: ${fallback}` : ". API javobi JSON formatida emas."}`,
    );
  }
  return data as T;
}


const PASSWORD_HASH_ITERATIONS = 600_000;

function bytesToHex(value: Uint8Array): string {
  return Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

// PBKDF2 runs in the visitor's browser, not on the Cloudflare Free Worker.
// The Worker only stores and compares the resulting 256-bit verifier.
async function derivePasswordKey(password: string, saltHex: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Brauzeringiz xavfsiz parol tekshiruvini qo‘llab-quvvatlamaydi.");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const saltBytes = hexToBytes(saltHex);
  const saltBuffer = new ArrayBuffer(saltBytes.byteLength);
  new Uint8Array(saltBuffer).set(saltBytes);

  const result = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBuffer,
      iterations: PASSWORD_HASH_ITERATIONS,
    },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(result));
}

async function getPasswordSalt(identifier: string): Promise<string> {
  const response = await fetch(
    "/api/auth/salt?identifier=" + encodeURIComponent(identifier.trim().toLowerCase()),
    {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    },
  );
  const data = await readResponse<AuthResponse>(response);
  if (!data.salt || !/^[a-f0-9]{32}$/i.test(data.salt)) {
    throw new Error("Parol xavfsizlik ma’lumotini olish amalga oshmadi.");
  }
  return data.salt.toLowerCase();
}

let accountRequest: { epoch: number; promise: Promise<ShuhartAccount | null> } | null = null;

export function getCurrentAccount(): Promise<ShuhartAccount | null> {
  const epoch = accountEpoch;
  if (accountRequest?.epoch === epoch) return accountRequest.promise;
  const promise = (async () => {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (epoch !== accountEpoch) return activeAccount;
      if (!response.ok) {
        if (response.status === 401) setActiveAccount(null);
        return null;
      }
      const data = (await response.json()) as AuthResponse;
      if (epoch !== accountEpoch) return activeAccount;
      if (data.authenticated === true && data.user) {
        setActiveAccount(data.user);
        return data.user;
      }
      if (data.authenticated === false) setActiveAccount(null);
      return null;
    } catch {
      return null;
    }
  })();
  accountRequest = { epoch, promise };
  void promise.finally(() => {
    if (accountRequest?.promise === promise) accountRequest = null;
  });
  return promise;
}

export async function registerAccount(
  email: string,
  username: string,
  password: string,
): Promise<ShuhartAccount> {
  if (password.length < 8 || password.length > 128) {
    throw new Error("Parol 8–128 belgidan iborat bo‘lishi kerak.");
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordSalt = bytesToHex(salt);
  const passwordKey = await derivePasswordKey(password, passwordSalt);
  const response = await fetch("/api/auth/register", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, username, passwordSalt, passwordKey }),
  });
  const data = await readResponse<AuthResponse>(response);
  if (!data.user) throw new Error("Akkaunt yaratilmadi. Qayta urinib ko‘ring.");
  accountEpoch++;
  setActiveAccount(data.user);
  return data.user;
}

export async function loginAccount(
  identifier: string,
  password: string,
): Promise<ShuhartAccount> {
  if (password.length < 8 || password.length > 128) {
    throw new Error("Parol noto‘g‘ri yoki juda qisqa.");
  }
  const salt = await getPasswordSalt(identifier);
  const passwordKey = await derivePasswordKey(password, salt);
  const response = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ identifier, passwordKey }),
  });
  const data = await readResponse<AuthResponse>(response);
  if (!data.user) throw new Error("Kirish amalga oshmadi. Qayta urinib ko‘ring.");
  accountEpoch++;
  setActiveAccount(data.user);
  return data.user;
}

export async function logoutAccount(): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as AuthResponse;
    throw new Error(data.error || "Hisobdan chiqib bo‘lmadi.");
  }
  accountEpoch++;
  setActiveAccount(null);
}
