import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { BrowseController } from "./browse.controller";
import { BrowseService } from "./browse.service";

@Module({
  imports: [AuthModule],
  controllers: [BrowseController],
  providers: [BrowseService],
})
export class BrowseModule {}
