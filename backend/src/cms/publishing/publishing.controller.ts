import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard, type AuthenticatedRequest } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { PublishingService } from "./publishing.service";
import { PublishDto, ScheduleDto } from "./publishing.dto";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Publishing")
@Controller("admin/cms/revisions")
export class PublishingController {
  constructor(private readonly s: PublishingService) {}
  @ApiOperation({ summary: "Publish" })
  @Post(":revisionId/publish")
  @RequirePermissions("cms.publish")
  publish(@Req() r: AuthenticatedRequest, @Param("revisionId", ParseUUIDPipe) id: string, @Body() _d: PublishDto) {
    void _d;
    return this.s.publish(r.principal!, id);
  }
  @ApiOperation({ summary: "Schedule" })
  @Post(":revisionId/schedule")
  @RequirePermissions("cms.publish.schedule")
  schedule(@Req() r: AuthenticatedRequest, @Param("revisionId", ParseUUIDPipe) id: string, @Body() d: ScheduleDto) {
    return this.s.schedule(r.principal!, id, d);
  }
  @ApiOperation({ summary: "Cancel" })
  @Post("schedules/:scheduleId/cancel")
  @RequirePermissions("cms.publish.schedule")
  cancel(@Param("scheduleId", ParseUUIDPipe) id: string) {
    return this.s.cancelSchedule(id);
  }
  @ApiOperation({ summary: "Queue" })
  @Get("publication-queue")
  @RequirePermissions("cms.publish.read")
  queue() {
    return this.s.queue();
  }
  @ApiOperation({ summary: "History" })
  @Get("publication-history")
  @RequirePermissions("cms.publication.read")
  history(@Query("contentItemId") contentItemId?: string) {
    return this.s.history(contentItemId);
  }
  @ApiOperation({ summary: "Unpublish" })
  @Post(":revisionId/unpublish")
  @RequirePermissions("cms.unpublish")
  unpublish(@Param("revisionId", ParseUUIDPipe) id: string) {
    return this.s.unpublish(id);
  }
}
