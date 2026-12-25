import { Module } from "@nestjs/common";

import { AdminAuthModule } from "../admin-auth/admin-auth.module";
import { BrowseModule } from "../browse/browse.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { HomemadeAdminController } from "./homemade-admin.controller";
import { HomemadeAdminService } from "./homemade-admin.service";
import { HomemadeBrowseController } from "./homemade-browse.controller";
import { HomemadeController } from "./homemade.controller";
import { HomemadeOrdersRunner } from "./homemade-orders.runner";
import { HomemadeOrdersService } from "./homemade-orders.service";
import { HomemadePaymentsAdminController } from "./homemade-payments-admin.controller";
import { HomemadePaymentsAdminService } from "./homemade-payments-admin.service";
import { HomemadePaymentsService } from "./homemade-payments.service";
import { HomemadeProductsService } from "./homemade-products.service";

/** Things people make at home, and the orders for them. */
@Module({
  imports: [AdminAuthModule, BrowseModule, NotificationsModule],
  controllers: [
    HomemadeController,
    HomemadeBrowseController,
    HomemadeAdminController,
    HomemadePaymentsAdminController,
  ],
  providers: [
    HomemadeAdminService,
    HomemadeOrdersRunner,
    HomemadeOrdersService,
    HomemadePaymentsAdminService,
    HomemadePaymentsService,
    HomemadeProductsService,
  ],
})
export class HomemadeModule {}
