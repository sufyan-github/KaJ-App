import { Module } from "@nestjs/common";

import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { BrowseModule } from "../browse/browse.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { HomemadeAdminController } from "./homemade-admin.controller";
import { HomemadeAdminService } from "./homemade-admin.service";
import { HomemadeBrowseController } from "./homemade-browse.controller";
import { HomemadeController } from "./homemade.controller";
import { HomemadeOrdersService } from "./homemade-orders.service";
import { HomemadeProductsService } from "./homemade-products.service";

/** Things people make at home, and the orders for them. */
@Module({
  imports: [AdminAuthModule, BrowseModule, NotificationsModule],
  controllers: [
    HomemadeController,
    HomemadeBrowseController,
    HomemadeAdminController,
  ],
  providers: [
    HomemadeAdminService,
    HomemadeOrdersService,
    HomemadeProductsService,
  ],
})
export class HomemadeModule {}
