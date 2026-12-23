import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import {
  BdappsGatewayClient,
  BdappsGatewayEndpoint,
  BdappsGatewayResponse,
} from "./bdapps-gateway.client";

const TIMEOUT_MS = 12_000;

/**
 * Calls BDApps from this process instead of through the PHP gateway
 * (BDAPPS_CONNECTION=direct). Keeps the gateway's contract, so the SMS and
 * operator adapters work with either one. BDApps must have this server's
 * outbound IP addresses on the application's allow-list (E1303 otherwise).
 */
@Injectable()
export class BdappsDirectClient extends BdappsGatewayClient {
  private readonly logger = new Logger(BdappsDirectClient.name);
  private readonly apiBase: string;
  private readonly appCode: string;
  private readonly appHash: string;
  private readonly credentials: { applicationId: string; password: string };
  private readonly smsSource: string;

  constructor(config: ConfigService) {
    super(config);
    this.apiBase = config
      .get<string>("BDAPPS_API_BASE", "https://developer.bdapps.com")
      .replace(/\/+$/u, "");
    this.appCode = config.get<string>("BDAPPS_APP_CODE", "app.kaaj.mobile");
    this.appHash = config.get<string>("BDAPPS_APP_HASH", "");
    this.credentials = {
      applicationId: config.get<string>("BDAPPS_APP_ID", ""),
      password: config.get<string>("BDAPPS_PASSWORD", ""),
    };
    this.smsSource = config.get<string>("BDAPPS_SMS_SOURCE_ADDRESS", "");
  }

  override async post(
    endpoint: BdappsGatewayEndpoint,
    payload: Record<string, string>,
  ): Promise<BdappsGatewayResponse> {
    switch (endpoint) {
      case "otp_request.php":
        return this.call("/subscription/otp/request", {
          subscriberId: payload.subscriberId,
          applicationHash: this.appHash,
          applicationMetaData: {
            client: "MOBILEAPP",
            device: "App",
            os: "android",
            appCode: this.appCode,
          },
        });
      case "otp_verify.php":
        return this.call("/subscription/otp/verify", {
          otp: payload.otp,
          referenceNo: payload.referenceNo,
        });
      case "status.php":
        return this.call("/subscription/getStatus", {
          subscriberId: payload.subscriberId,
        });
      case "unsubscribe.php": {
        const response = await this.call("/subscription/send", {
          action: "0",
          subscriberId: payload.subscriberId,
        });
        // E1356: already unregistered, which is what the caller asked for.
        return response.statusCode === "S1000" ||
          response.statusCode === "E1356"
          ? { statusCode: "S1000", subscriptionStatus: "UNREGISTERED" }
          : response;
      }
      case "sms_send.php": {
        const response = await this.call("/sms/send", {
          version: "1.0",
          deliveryStatusRequest: "0",
          destinationAddresses: [payload.subscriberId],
          message: payload.message,
          ...(this.smsSource ? { sourceAddress: this.smsSource } : {}),
        });
        // The request can succeed while its single destination failed.
        const [destination] = Array.isArray(response.destinationResponses)
          ? (response.destinationResponses as Array<Record<string, unknown>>)
          : [];
        return response.statusCode === "S1000" &&
          typeof destination?.statusCode === "string"
          ? { ...response, statusCode: destination.statusCode }
          : response;
      }
    }
  }

  private async call(
    path: string,
    data: Record<string, unknown>,
  ): Promise<BdappsGatewayResponse> {
    let parsed: unknown;
    try {
      const response = await fetch(`${this.apiBase}${path}`, {
        body: JSON.stringify({ ...this.credentials, ...data }),
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    const statusCode =
      typeof parsed === "object" && parsed !== null && "statusCode" in parsed
        ? parsed.statusCode
        : null;
    // Codes only: subscriber ids, OTPs, messages and credentials stay out.
    if (typeof statusCode !== "string") {
      this.logger.error({ event: "bdapps_call_failed", path });
      throw new ServiceUnavailableException(
        "The mobile operator service is temporarily unavailable.",
      );
    }
    this.logger.log({ event: "bdapps_call", path, statusCode });
    return parsed as BdappsGatewayResponse;
  }
}
