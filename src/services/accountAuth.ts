export interface ShuhartAccount {
  id: string;
  username: string;
}

interface AuthResponse {
  authenticated?: boolean;
  user?: ShuhartAccount;
  error?: string;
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
      .replace(/\\s+/g, " ")
      .trim()
      .slice(0, 140);
    throw new Error(
      data.error ||
        `Server HTTP ${response.status}${fallback ? `: ${fallback}` : ". API javobi JSON formatida emas."}`,
    );
  }
  return data as T;
}

export async function getCurrentAccount(): Promise<ShuhartAccount | null> {
  try {
    const response = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as AuthResponse;
    return data.authenticated && data.user ? data.user : null;
  } catch {
    return null;
  }
}

export async function registerAccount(
  email: string,
  username: string,
  password: string,
): Promise<ShuhartAccount> {
  const response = await fetch("/api/auth/register", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, username, password }),
  });
  const data = await readResponse<AuthResponse>(response);
  if (!data.user) throw new Error("Akkaunt yaratilmadi. Qayta urinib ko‘ring.");
  return data.user;
}

export async function loginAccount(
  identifier: string,
  password: string,
): Promise<ShuhartAccount> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await readResponse<AuthResponse>(response);
  if (!data.user) throw new Error("Kirish amalga oshmadi. Qayta urinib ko‘ring.");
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
}
