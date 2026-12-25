import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { BrowseLimiter } from "./browse-limiter";
import { BrowseController } from "./browse.controller";
import { BrowseService } from "./browse.service";

@Module({
  imports: [AuthModule],
  controllers: [BrowseController],
  providers: [BrowseLimiter, BrowseService],
  exports: [BrowseLimiter],
})
export class BrowseModule {}
