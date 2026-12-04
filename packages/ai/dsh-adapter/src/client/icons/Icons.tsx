export function ServerGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="3" y="3.5" width="14" height="5" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
      <rect x="3" y="11.5" width="14" height="5" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="6.5" cy="6" r="0.9" fill="currentColor" />
      <circle cx="6.5" cy="14" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function SubnavMenuGlyph({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M7.5 3.5V16.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10.5 7.5H14.5M10.5 10.5H14.5M10.5 13.5H13"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}
