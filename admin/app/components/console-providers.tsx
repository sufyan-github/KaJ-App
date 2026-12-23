"use client";
import { KumoLocaleProvider } from "@cloudflare/kumo";
import { CSPProvider } from "@cloudflare/kumo/primitives/csp-provider";
import { ReactNode } from "react";

/** Gives Kumo's own style tags the page nonce, so the CSP stays strict. */
export function ConsoleProviders({
  nonce,
  children,
}: {
  nonce?: string;
  children: ReactNode;
}) {
  return <CSPProvider nonce={nonce}>{children}</CSPProvider>;
}

/** Kumo's few built-in words, in the console's language. */
export function KumoWords({
  bangla,
  children,
}: {
  bangla: boolean;
  children: ReactNode;
}) {
  return (
    <KumoLocaleProvider
      translations={
        bangla
          ? { layerDialog: { close: "ফিরে যান", cancel: "বাতিল" } }
          : { layerDialog: { close: "Go back", cancel: "Cancel" } }
      }
    >
      {children}
    </KumoLocaleProvider>
  );
}
