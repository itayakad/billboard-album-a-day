import type { Provider } from "../types";

export function ProviderLogo({ provider, size = 28 }: { provider: Provider; size?: number }) {
  if (provider === "spotify") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Spotify">
        <circle cx="12" cy="12" r="12" fill="#1DB954" />
        <path
          fill="#000"
          d="M17.52 17.34c-.24.36-.66.48-1.02.24-2.82-1.74-6.36-2.1-10.56-1.14-.42.12-.78-.18-.9-.54-.12-.42.18-.78.54-.9 4.56-1.02 8.52-.6 11.64 1.32.42.18.48.66.3 1.02zm1.44-3.3c-.3.42-.84.6-1.26.3-3.24-1.98-8.16-2.58-11.94-1.38-.48.12-1.02-.12-1.14-.6-.12-.48.12-1.02.6-1.14 4.38-1.32 9.78-.66 13.5 1.62.36.18.54.78.24 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.3c-.6.18-1.2-.18-1.38-.72-.18-.6.18-1.2.72-1.38 4.26-1.26 11.28-1.02 15.72 1.62.54.3.72 1.02.42 1.56-.3.42-1.02.6-1.56.3z"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Apple Music">
      <defs>
        <linearGradient id="am-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FA5C74" />
          <stop offset="1" stopColor="#FA233B" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="5.5" fill="url(#am-grad)" />
      <path
        fill="#fff"
        d="M16.6 5.2 9.9 6.6c-.3.06-.5.32-.5.62v7.73a2.3 2.3 0 0 0-1.1-.27c-1.15 0-2.1.78-2.1 1.75s.95 1.75 2.1 1.75 2.1-.78 2.1-1.75V9.66l5.6-1.17v5.2a2.3 2.3 0 0 0-1.1-.27c-1.15 0-2.1.78-2.1 1.75s.95 1.75 2.1 1.75 2.1-.78 2.1-1.75V5.82c0-.4-.37-.7-.76-.62z"
      />
    </svg>
  );
}
