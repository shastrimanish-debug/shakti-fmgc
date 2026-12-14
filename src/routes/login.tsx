import { createFileRoute, Navigate } from "@tanstack/react-router";
import { GROK_PROVIDERS, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { usePrefs } from "@/lib/prefs";
import { LangMenu } from "@/components/lang-menu";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const { user, isPending } = useCurrentUserState();
  const { tx } = usePrefs();
  if (isPending) {
    return (
      <main className="grid min-h-screen place-items-center bg-bg text-ink">
        <p className="font-display text-4xl">SHAKTI</p>
      </main>
    );
  }
  if (user) return <Navigate to="/" />;
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4 py-10 text-ink">
      <div className="w-full max-w-md">
        <p className="font-display text-5xl">SHAKTI</p>
        <p className="mt-2 text-sm text-muted">{tx("powered")}</p>
        <h1 className="mt-6 font-display text-3xl">{tx("authFor")}</h1>
        <p className="mt-2 text-sm text-muted">{tx("loginLead")}</p>
        <ul className="mt-4 grid gap-1 text-sm text-muted">
          <li>{tx("teamLine")} · {tx("realtime")}</li>
          <li>{tx("gstLine")} · {tx("printLine")}</li>
          <li>{tx("worksOff")} · {tx("bothScreens")}</li>
        </ul>
        <div className="mt-6">
          <LangMenu />
        </div>
        <div className="mt-6 grid gap-2">
          {GROK_PROVIDERS.map((provider) => (
            <button
              key={provider.providerId}
              type="button"
              onClick={() => void signIn(provider.providerId, { callbackURL: "/" })}
              className="press h-11 rounded-sm border border-line bg-surface text-sm font-medium"
            >
              {provider.providerId.includes("google") ? tx("google") : tx("x")}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
