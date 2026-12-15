import { startGoogleOAuthAction } from "@/app/actions/auth-actions";

interface GoogleOAuthButtonProps {
  label?: string;
  nextPath?: string;
}

export function GoogleOAuthButton({
  label = "Google ile Devam Et",
  nextPath = "/profil",
}: GoogleOAuthButtonProps) {
  return (
    <form action={startGoogleOAuthAction} className="w-full">
      <input type="hidden" name="next" value={nextPath} />
      <button
        type="submit"
        className="inline-flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground shadow-2xs transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
        >
          <path
            fill="currentColor"
            d="M21.35 11.1H12v2.92h5.35c-.24 1.41-1.61 4.13-5.35 4.13-3.22 0-5.85-2.67-5.85-5.95s2.63-5.95 5.85-5.95c1.84 0 3.07.78 3.77 1.45l2.58-2.48C16.69 3.68 14.56 2.8 12 2.8 6.92 2.8 2.8 6.92 2.8 12s4.12 9.2 9.2 9.2c5.31 0 8.83-3.73 8.83-8.98 0-.6-.07-1.06-.15-1.52Z"
          />
        </svg>
        <span>{label}</span>
      </button>
    </form>
  );
}
