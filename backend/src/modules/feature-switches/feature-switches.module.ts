import { Global, Module } from "@nestjs/common";

import { AppNoticeController } from "./app-notice.controller";
import { FeatureSwitchesService } from "./feature-switches.service";

@Global()
@Module({
  controllers: [AppNoticeController],
  providers: [FeatureSwitchesService],
  exports: [FeatureSwitchesService],
})
export class FeatureSwitchesModule {}
