/** Where the account lives. Both values are public by design: what protects a diary is the sign-in and the row rules in supabase/schema.sql. */
const url = (import.meta.env?.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';
const key = (import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '';
export const cloud = url && key ? { url, key } : null;
/** A secret key must never reach a browser. */
export const wrongKey = key.startsWith('sb_secret_') || key.split('.').length === 3 && (() => { try { return (JSON.parse(atob(key.split('.')[1]!)) as { role?: string }).role === 'service_role'; } catch { return false; } })();
