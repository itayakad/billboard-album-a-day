/** Round pencil button at the right end of a Collection hero heading. */
export function HeroEditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="rushmore-edit hero-edit" aria-label={label} onClick={onClick}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
        <path d="M13.5 6.5l4 4" />
      </svg>
    </button>
  );
}
