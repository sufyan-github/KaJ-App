"use client";
import { FormEvent, useEffect, useState } from "react";
import {
  AdminLocale,
  friendlyAdminError,
  setActiveAdminLocale,
  tr,
} from "@/lib/admin-i18n";
import { OperationsConsole } from "./components/operations-console";
import { SignIn } from "./components/sign-in";
type Admin = {
  email: string;
  role: string;
  userId: string;
};
type Stage = "checking" | "login" | "totp" | "dashboard";
function readError(body: unknown): string {
  if (body && typeof body === "object" && "error" in body) {
    const error = (
      body as {
        error?: {
          message?: unknown;
        };
      }
    ).error;
    if (typeof error?.message === "string") return error.message;
  }
  return "Something went wrong. Try again.";
}
export default function AdminPage() {
  const [locale, setLocale] = useState<AdminLocale>("en");
  setActiveAdminLocale(locale);
  const [stage, setStage] = useState<Stage>("checking");
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [challengeToken, setChallengeToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const saved = window.localStorage.getItem("kaaj.admin.locale");
    if (saved === "bn" || saved === "en") changeLocale(saved);
  }, []);
  function changeLocale(next: AdminLocale) {
    setLocale(next);
    setActiveAdminLocale(next);
    window.localStorage.setItem("kaaj.admin.locale", next);
    document.documentElement.lang = next;
  }
  useEffect(() => {
    fetch("/api/admin/session", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const body = await response.json();
        setAdmin(body.data);
        setStage("dashboard");
      })
      .catch(() => setStage("login"));
  }, []);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const body = await response.json();
      if (!response.ok)
        return setError(friendlyAdminError(new Error(readError(body))));
      setChallengeToken(body.data.challengeToken);
      setStage("totp");
    } catch (caught) {
      setError(friendlyAdminError(caught));
    } finally {
      setBusy(false);
    }
  }
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/admin/totp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ challengeToken, code: form.get("code") }),
      });
      const body = await response.json();
      if (!response.ok)
        return setError(friendlyAdminError(new Error(readError(body))));
      setAdmin(body.data);
      setStage("dashboard");
    } catch (caught) {
      setError(friendlyAdminError(caught));
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    setError("");
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      setAdmin(null);
      setChallengeToken("");
      setStage("login");
    } catch (caught) {
      setError(friendlyAdminError(caught));
    } finally {
      setBusy(false);
    }
  }
  if (stage === "checking") {
    return (
      <main className="center">
        <div className="loader" aria-label={tr("Checking secure session")} />
      </main>
    );
  }
  if (stage === "login" || stage === "totp") {
    return (
      <SignIn
        stage={stage}
        busy={busy}
        error={error}
        locale={locale}
        onLocaleChange={changeLocale}
        onSubmit={stage === "login" ? login : verify}
        onRestart={() => {
          setError("");
          setStage("login");
        }}
      />
    );
  }
  return admin ? (
    <OperationsConsole
      admin={admin}
      busy={busy}
      logout={logout}
      locale={locale}
      onLocaleChange={changeLocale}
    />
  ) : null;
}
