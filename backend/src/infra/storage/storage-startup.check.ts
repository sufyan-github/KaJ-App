import { randomUUID } from "node:crypto";

import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { schedulersEnabled } from "../../common/scheduling/schedulers-enabled";
import { STORAGE_PORT, StoragePort } from "./storage.port";

const TIMEOUT_MS = 15_000;

/**
 * Sends one tiny file to the photo store the way the app does, once at start,
 * and says in the log why the store refused it. Phones upload straight to the
 * store, so without this a wrong key or region leaves no trace on the server.
 * The log holds the shape of the settings, never a key or a signed address.
 */
@Injectable()
export class StorageStartupCheck implements OnModuleInit {
  private readonly logger = new Logger(StorageStartupCheck.name);

  constructor(
    private readonly config: ConfigService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {}

  onModuleInit() {
    if (!schedulersEnabled()) return;
    void this.run();
  }

  /** True when an upload works. Never throws: photos must not stop the API. */
  async run(): Promise<boolean> {
    const key = `private/pending/startup-check/${randomUUID()}.jpg`;
    try {
      const body = new Uint8Array([0xff, 0xd8, 0xff]);
      const signed = await this.storage.createUploadUrl({
        contentType: "image/jpeg",
        expiresInSeconds: 60,
        key,
        sizeBytes: body.byteLength,
      });
      const response = await fetch(signed.uploadUrl, {
        body,
        headers: signed.requiredHeaders,
        method: "PUT",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        this.fail(`HTTP ${response.status} ${reason(await response.text())}`);
        return false;
      }
      await this.storage.deleteObject(key);
      this.logger.log("Photo storage check passed");
      return true;
    } catch (error) {
      this.fail(describe(error));
      return false;
    }
  }

  private fail(why: string) {
    this.logger.error(`Photo storage check failed: ${why}; ${this.shape()}`);
  }

  private shape(): string {
    const read = (name: string) => this.config.get<string>(name) ?? "";
    const key = read("S3_KEY");
    const secret = read("S3_SECRET");
    const padded = ["S3_KEY", "S3_SECRET", "S3_BUCKET", "S3_REGION"].filter(
      (name) => read(name) !== read(name).trim(),
    );
    return [
      `bucket=${clean(read("S3_BUCKET"))}`,
      `region=${clean(read("S3_REGION"))}`,
      `endpoint=${endpointShape(read("S3_ENDPOINT"))}`,
      `access key id: ${key.length} characters`,
      `secret: ${secret.length} characters`,
      `spaces around: ${padded.join(",") || "none"}`,
    ].join(", ");
  }
}

/** The store's own <Code> and <Message>; the rest may repeat the request. */
function reason(body: string): string {
  const read = (tag: string) =>
    new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(body)?.[1] ?? "";
  return clean(`${read("Code")} ${read("Message")}`.trim() || "no reason");
}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return "unknown error";
  const cause = error.cause as { code?: unknown } | undefined;
  const code = typeof cause?.code === "string" ? ` ${cause.code}` : "";
  return clean(`${error.name}${code}: ${error.message}`);
}

/** Hides anything long enough to be a key, in case one is in the wrong box. */
function clean(value: string): string {
  return value.replace(/[A-Za-z0-9+/_=-]{24,}/g, "<hidden>").slice(0, 200);
}

function endpointShape(value: string): string {
  try {
    const url = new URL(value);
    const host = url.hostname.split(".").slice(1).join(".") || url.hostname;
    const path = url.pathname === "/" ? "" : " with a path";
    return `${url.protocol}//*.${host}${path}`;
  } catch {
    return "not an address";
  }
}
