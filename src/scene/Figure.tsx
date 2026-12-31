const SPARKS: [x: number, y: number, r: number, delay: number][] = [
  [-19, -33, 1.7, 0], [17, -44, 1.4, 0.12], [-12, -52, 1.3, 0.26], [23, -28, 1.6, 0.34], [4, -58, 1.5, 0.05], [-25, -18, 1.2, 0.42], [13, -56, 1.1, 0.5], [-20, -46, 1.1, 0.6],
];

/**
 * The person on the path, drawn once and used wherever they appear. `data-dance` on a parent with the class
 * `climber` lets go of the pole, lifts the arms and dances; without it they stand as walkers do.
 */
export function Figure({ dark, soft }: { dark: boolean; soft?: boolean }) {
  const coat = 'var(--flag)';
  const dim = dark ? '#0d1626' : soft ? 'var(--ink-2)' : '#2a2f36';
  const pack = dark ? '#22304a' : '#454b4a';
  const skin = dark ? '#c9a98a' : '#b98a67';
  return (
    <>
      <g className="climber-sparks" fill={dark ? '#ffe3a6' : 'var(--amber)'}>
        {SPARKS.map(([x, y, r, delay], i) => (
          <path key={i} style={{ '--x': `${x * 0.55}px`, '--y': `${y * 0.28}px`, animationDelay: `${delay}s` } as React.CSSProperties} transform={`translate(${x} ${y}) scale(${r})`} d="M0-3.200Q.35-.35 3.200 0 .35.35 0 3.200-.35.35-3.200 0-.35-.35 0-3.200Z" />
        ))}
      </g>
      <g className="climber-body" strokeLinecap="round" strokeLinejoin="round">
        {/* pole, planted ahead */}
        <path className="climber-pole" d="M9.6-20.6 12.6-.2" stroke={dim} strokeWidth="1.1" />
        {/* far leg */}
        <path className="climber-leg climber-leg-b" d="M-.8-17.5-2.6-9.4-6-.6h3.4" stroke={dim} strokeWidth="3.9" fill="none" opacity="0.82" />
        {/* near leg */}
        <path className="climber-leg climber-leg-a" d="M.6-17.5 4.4-9.6 3.4-.6h3.5" stroke={dim} strokeWidth="4.2" fill="none" />
        <g className="climber-top">
          {/* pack with a rolled mat */}
          <path d="M-8.6-29.4c-1.2 3-1.5 7.6-.9 11.2.2 1.2 1.2 1.9 2.4 1.8l3.6-.4.8-13.4-3.4-.9c-1.1-.3-2.1.6-2.5 1.7Z" fill={pack} />
          <rect x="-9.6" y="-32.4" width="7.4" height="3" rx="1.5" fill={dark ? '#5a6b88' : '#8a8f7c'} transform="rotate(8 -6 -31)" />
          {/* both arms in the air, for a moment */}
          <g className="climber-arms">
            <path className="climber-arm climber-arm-a" d="M4.400-28.600 9.200-34 9.800-40.500" stroke={coat} strokeWidth="3.1" fill="none" />
            <path className="climber-arm climber-arm-b" d="M-1.600-28.600-6.600-34-7.600-40.500" stroke={coat} strokeWidth="3.1" fill="none" />
          </g>
          {/* coat, leaning into the slope */}
          <path d="M-2.6-31.2c1.9-1.5 4.9-1.3 6.1.7 1 1.8.8 7.8.1 13.6-2.2.9-4.9 1-7.1.2-.5-5.2-.6-12.9.9-14.5Z" fill={coat} />
          {/* arm reaching for the pole */}
          <g className="climber-pole">
            <path d="M2.6-28.4 6.4-23.4 9.6-21" stroke={coat} strokeWidth="3.1" fill="none" />
            <circle cx="9.8" cy="-20.8" r="1.25" fill={skin} />
          </g>
          {/* head and hat */}
          <circle cx="2.8" cy="-34.9" r="3.05" fill={skin} />
          <path d="M-.5-35.6c.1-2.9 1.7-4.2 3.6-4.1 1.9.1 3.2 1.4 3.1 3.6-2.1-.5-4.6-.4-6.7.5Z" fill={dark ? '#0d1626' : '#2a2f36'} />
          {dark && <circle cx="6" cy="-36.4" r="1.1" fill="#fff3d6" />}
        </g>
      </g>
    </>
  );
}
