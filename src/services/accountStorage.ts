// Keep legacy unowned data untouched. Never read or write it as an account.
let accountId: string | null = null;
export function setLibraryAccount(id: string | null) { accountId = id; }
export function getLibraryAccount() { return accountId; }
export function readAccountStorage(key: string): string | null {
  if (!accountId) return null;
  return localStorage.getItem(key + ":account:" + encodeURIComponent(accountId));
}
export function writeAccountStorage(key: string, value: string): void {
  if (!accountId) return;
  localStorage.setItem(key + ":account:" + encodeURIComponent(accountId), value);
}
