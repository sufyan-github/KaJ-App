import { createHash } from "node:crypto";
import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  Req,
  Res,
} from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { Request, Response } from "express";

import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AUTH_RATE_LIMITER, AuthRateLimiter } from "../auth/auth-rate-limiter";
import { cardPage, messagePage } from "./work-card.page";
import { WorkCardService } from "./work-card.service";

const PAGES_PER_IP = 60;
/** One person looking twice within the hour is one view. */
const VIEW_WINDOW_SECONDS = 60 * 60;
/** Link previews in chat apps, search engines and scripts are not people. */
const ROBOT =
  /bot|crawl|spider|preview|whatsapp|facebookexternalhit|telegram|curl|wget|python|okhttp/i;

/** The web page a scanned card opens; needs no app and no sign-in. */
@ApiExcludeController()
@Controller("card")
export class WorkCardPageController {
  constructor(
    private readonly cards: WorkCardService,
    @Inject(AUTH_RATE_LIMITER) private readonly limiter: AuthRateLimiter,
  ) {}

  @Get(":code")
  @Policy(Policies.public())
  async open(
    @Param("code") code: string,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    response.set({
      // Turning a card off has to work at once.
      "Cache-Control": "no-store",
      // No scripts at all; pictures come from the file storage.
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; img-src http: https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    });
    const send = (status: HttpStatus, html: string) =>
      response.status(status).type("html").send(html);

    const ip = createHash("sha256")
      .update(request.ip || request.socket.remoteAddress || "unknown")
      .digest("hex");
    const limit = await this.limiter.consume({
      key: ip,
      limit: PAGES_PER_IP,
      scope: "work-card-ip",
      windowSeconds: 60,
    });
    if (!limit.allowed)
      return send(HttpStatus.TOO_MANY_REQUESTS, messagePage("busy"));

    const card = await this.cards.byCode(code);
    if (!card) return send(HttpStatus.NOT_FOUND, messagePage("closed"));
    if (!ROBOT.test(request.get("user-agent") ?? "bot")) {
      const view = await this.limiter.consume({
        key: `${card.id}:${ip}`,
        limit: 1,
        scope: "work-card-view",
        windowSeconds: VIEW_WINDOW_SECONDS,
      });
      if (view.allowed) await this.cards.countView(card.id);
    }
    return send(HttpStatus.OK, cardPage(card.facts, this.cards.siteUrl));
  }
}
