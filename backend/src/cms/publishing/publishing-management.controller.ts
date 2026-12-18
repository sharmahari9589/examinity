import { Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { PublishingService } from "./publishing.service";

@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Publishing Management")
@Controller("admin/cms")
export class PublishingManagementController {
  constructor(private readonly service: PublishingService) {}
  @ApiOperation({ summary: "Cancel" })
  @Post("scheduled/:scheduleId/cancel")
  @RequirePermissions("cms.publish.schedule")
  cancel(@Param("scheduleId", ParseUUIDPipe) id: string) {
    return this.service.cancelSchedule(id);
  }
  @ApiOperation({ summary: "Queue" })
  @Get("publishing/queue")
  @RequirePermissions("cms.publish.read")
  queue() {
    return this.service.queue();
  }
  @ApiOperation({ summary: "History" })
  @Get("publishing/history")
  @RequirePermissions("cms.publication.read")
  history(@Query("contentItemId") contentItemId?: string) {
    return this.service.history(contentItemId);
  }
  @ApiOperation({ summary: "Unpublish" })
  @Post("content/:contentId/unpublish")
  @RequirePermissions("cms.unpublish")
  unpublish(@Param("contentId", ParseUUIDPipe) id: string) {
    return this.service.unpublishContent(id);
  }
}
