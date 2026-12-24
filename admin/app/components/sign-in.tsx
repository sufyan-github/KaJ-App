"use client";
import { Banner, Button, Input } from "@cloudflare/kumo";
import {
  BroomIcon,
  EyeIcon,
  EyeSlashIcon,
  LightningIcon,
  LockKeyIcon,
  StudentIcon,
  TruckIcon,
} from "@phosphor-icons/react";
import { FormEvent, useState } from "react";
import { type AdminLocale, tr } from "@/lib/admin-i18n";

type Props = {
  stage: "login" | "totp";
  busy: boolean;
  error: string;
  locale: AdminLocale;
  onLocaleChange: (locale: AdminLocale) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onRestart: () => void;
};

/** Password, then the authenticator code, beside a map of the town. */
export function SignIn(props: Props) {
  const { stage, busy, error, locale, onLocaleChange } = props;
  return (
    <main className="sign-in">
      <Town />
      <section className="sign-in-side">
        <div className="locale-switch" role="group" aria-label={tr("Language")}>
          {(["en", "bn"] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={locale === key ? "active" : ""}
              aria-pressed={locale === key}
              onClick={() => onLocaleChange(key)}
            >
              {key === "en" ? "EN" : "বাংলা"}
            </button>
          ))}
        </div>
        <form
          // Each step starts with empty fields.
          key={stage}
          className="sign-in-form"
          onSubmit={props.onSubmit}
        >
          <ol className="sign-in-steps">
            <li data-done aria-current={stage === "login" ? "step" : undefined}>
              {tr("Email and password")}
            </li>
            <li
              data-done={stage === "totp" || undefined}
              aria-current={stage === "totp" ? "step" : undefined}
            >
              {tr("6-digit code")}
            </li>
          </ol>
          <div>
            <h2>
              {tr(stage === "login" ? "Welcome back" : "Verify it’s you")}
            </h2>
            <p className="hint">
              {tr(
                stage === "login"
                  ? "Use your assigned operations account."
                  : "Enter the six-digit code from your authenticator app.",
              )}
            </p>
          </div>
          {stage === "login" ? <PasswordStep /> : <CodeStep busy={busy} />}
          {error && (
            <div role="alert">
              <Banner variant="error" title={tr(error)} />
            </div>
          )}
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
            {tr(
              busy
                ? "Please wait…"
                : stage === "login"
                  ? "Continue securely"
                  : "Open operations",
            )}
          </Button>
          {stage === "totp" && (
            <Button type="button" variant="ghost" onClick={props.onRestart}>
              {tr("Use another account")}
            </Button>
          )}
        </form>
        <p className="sign-in-note">
          <LockKeyIcon aria-hidden="true" />
          {tr("Every operational action is recorded in the audit trail.")}
        </p>
      </section>
    </main>
  );
}

function PasswordStep() {
  const [shown, setShown] = useState(false);
  return (
    <>
      <Input
        name="email"
        type="email"
        label={tr("Email address")}
        autoComplete="username"
        required
      />
      <div className="password">
        <Input
          name="password"
          type={shown ? "text" : "password"}
          label={tr("Password")}
          autoComplete="current-password"
          minLength={12}
          required
        />
        <Button
          type="button"
          variant="ghost"
          shape="square"
          icon={shown ? EyeSlashIcon : EyeIcon}
          aria-label={tr(shown ? "Hide it" : "Show it")}
          onClick={() => setShown(!shown)}
        />
      </div>
    </>
  );
}

function CodeStep({ busy }: { busy: boolean }) {
  return (
    <div className="code">
      <Input
        name="code"
        label={tr("Authenticator code")}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        autoFocus
        required
        // The code changes every 30 seconds, so it is sent once complete.
        onChange={(event) => {
          if (!busy && /^\d{6}$/u.test(event.target.value))
            event.target.form?.requestSubmit();
        }}
      />
    </div>
  );
}

const PINS = [
  [LightningIcon, "Electrician"],
  [StudentIcon, "Tutor"],
  [BroomIcon, "Cleaning"],
  [TruckIcon, "Delivery"],
] as const;

/** Rajshahi as an operator sees it: streets, the Padma, and work in it. */
function Town() {
  return (
    <section className="town">
      <div className="town-copy">
        <div className="sign-in-brand">
          <span aria-hidden="true">ক</span>
          {tr("KAAJ admin")}
        </div>
        <h1>{tr("All of KAAJ, run from one place.")}</h1>
        <p>
          {tr("Jobs, users, safety and payments across Rajshahi, in one view.")}
        </p>
      </div>
      <div className="town-map" aria-hidden="true">
        <svg viewBox="0 300 720 600">
          <g fill="#0f5a44">
            <path d="M-20 380h150v90H-20zM150 370h120v110H150zM290 385h170v85H290zM480 365h130v105H480zM630 380h120v95H630z" />
            <path d="M-20 495h110v110H-20zM110 500h180v95H110zM310 490h120v120H310zM450 495h150v100H450zM620 495h130v115H620z" />
            <path d="M-20 625h160v95H-20zM160 615h130v95H160zM310 630h170v70H310zM500 615h110v80H500zM630 630h120v60H630z" />
          </g>
          <path fill="#1a7a4e" d="M322 502h96v96h-96zM506 621h98v68h-98z" />
          <g fill="none" stroke="#2b8064" strokeWidth="5">
            <path d="M-20 482C160 470 300 494 460 480S640 486 740 484" />
            <path d="M-20 614C140 602 300 622 480 610S660 620 740 618" />
            <path d="M140 340C150 480 144 620 150 740M300 340c-6 140 4 270 0 390M470 340c10 130-2 250 18 370M618 340c-6 130 6 240 4 350" />
          </g>
          <path
            fill="#2a93a6"
            d="M-20 752C120 708 260 752 400 726S620 690 740 716V920H-20z"
          />
          <g fill="none" stroke="#7cc6d2" strokeWidth="3" strokeLinecap="round">
            <path d="M60 800c30-12 60-12 90 0M250 840c30-12 60-12 90 0M430 790c30-12 60-12 90 0M590 850c30-12 60-12 90 0" />
          </g>
          {/* A country boat under sail */}
          <g transform="translate(330 0)">
            <path fill="#f3ead6" d="M52 690v84H0c6-40 24-68 52-84z" />
            <path fill="#cde86c" d="M60 700c22 18 36 44 40 74H60z" />
            <path
              fill="#5b3a21"
              d="M-26 784c50 10 110 10 158-6-8 30-26 42-46 42H14c-20 0-34-14-40-36z"
            />
          </g>
          <path
            fill="none"
            stroke="#cde86c"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="2 14"
            d="M94 504C150 560 200 610 260 603S360 480 412 450"
          />
        </svg>
        {PINS.map(([Icon, name], index) => (
          <div className={`pin pin-${index + 1}`} key={name}>
            <span>
              <Icon />
            </span>
            {tr(name)}
          </div>
        ))}
      </div>
    </section>
  );
}
