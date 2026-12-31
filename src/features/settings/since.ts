/** How long ago the diary was last copied somewhere safe, in words. */
export function sinceBackup(iso: string | null): string {
  if (!iso) return 'No backup has been made yet.';
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return `The last backup was made ${days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}.`;
}
