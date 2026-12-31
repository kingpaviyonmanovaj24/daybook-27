/** Accepts what people paste ("github.com/me/app") and refuses anything that is not a web page. */
export function webAddress(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:(?!\d)/i.test(t) ? t : `https://${t}`);
    const real = url.hostname.includes('.') || url.hostname === 'localhost';
    return (url.protocol === 'https:' || url.protocol === 'http:') && real ? url.href : null;
  } catch {
    return null;
  }
}
export const siteName = (href: string) => {
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return href;
  }
};
