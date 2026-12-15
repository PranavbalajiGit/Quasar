"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, Mail } from "lucide-react";

export function LoginForm({
  next,
  showDemo,
}: {
  next: string;
  showDemo: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Could not sign in.");
      }
      router.replace(next || "/feed");
      router.refresh();
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Could not sign in.");
      setPending(false);
    }
  }

  function fillDemoCredentials(kind: "admin" | "reader") {
    setEmail(kind === "admin" ? "admin@quasar.local" : "reader@quasar.local");
    setPassword(kind === "admin" ? "quasar-admin" : "quasar-reader");
    setError(null);
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger/8 px-3 py-2.5 text-[12.5px] text-danger"
        >
          {error}
        </div>
      )}

      <div>
        <label htmlFor="email" className="field-label">
          Email
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@lab.example"
            className="input h-10 pl-10"
          />
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <label htmlFor="password" className="field-label !mb-0">
            Password
          </label>
          <span className="text-[10.5px] text-muted">Invite-only access</span>
        </div>
        <div className="relative">
          <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Your password"
            className="input h-10 pr-11 pl-10"
          />
          <button
            type="button"
            className="icon-btn absolute top-1/2 right-1 -translate-y-1/2 !size-8"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </button>
        </div>
      </div>

      <button type="submit" className="btn btn-primary h-10 w-full" disabled={pending}>
        {pending ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden /> Signing in…
          </>
        ) : (
          <>
            Enter the desk <ArrowRight className="size-4" aria-hidden />
          </>
        )}
      </button>

      {showDemo && (
        <div className="rounded-[var(--radius-sm)] border border-dashed border-line-strong bg-surface-2/60 p-3">
          <p className="mono text-[9.5px] tracking-[0.1em] text-muted uppercase">Local demo access</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" className="btn btn-outline !h-7 !min-h-7 !px-2.5 text-[11px]" onClick={() => fillDemoCredentials("reader")}>
              Fill reader
            </button>
            <button type="button" className="btn btn-outline !h-7 !min-h-7 !px-2.5 text-[11px]" onClick={() => fillDemoCredentials("admin")}>
              Fill admin
            </button>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
            reader@quasar.local / quasar-reader · admin@quasar.local / quasar-admin
          </p>
        </div>
      )}

      <p className="text-center text-[11px] leading-relaxed text-muted">
        There is no public registration. Access is granted by an admin invite.
      </p>
    </form>
  );
}
