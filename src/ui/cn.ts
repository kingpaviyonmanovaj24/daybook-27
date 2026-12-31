export const cn = (...parts: (string | false | null | undefined | 0)[]) => parts.filter(Boolean).join(' ');
/** Colour of a tint by name, as a CSS value. */
export const tintVar = (tint: string) => `var(--${tint})`;
/** Inline style that lets `tint` and friends pick up a colour. */
export const tinted = (tint: string, extra?: React.CSSProperties) => ({ '--tint': tintVar(tint), ...extra }) as React.CSSProperties;
export const step = (i: number) => ({ '--i': i }) as React.CSSProperties;
/** Whichever of the two scrolls on this device, body or window, goes back to the top. */
export const toTop = () => {
  document.body.scrollTo({ top: 0 });
  window.scrollTo({ top: 0 });
};
export const scroller = () => (getComputedStyle(document.body).overflowY === 'visible' ? document.documentElement : document.body);
