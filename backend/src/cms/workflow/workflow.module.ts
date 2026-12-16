import { Module } from "@nestjs/common";
import { AuditModule } from "../../audit/audit.module";
import { CmsWorkflowController } from "./workflow.controller";
import { WorkflowService } from "./workflow.service";
import { ExternalWorkflowService } from "./external-workflow.service";
@Module({
  imports: [AuditModule],
  controllers: [CmsWorkflowController],
  providers: [WorkflowService, ExternalWorkflowService],
  exports: [ExternalWorkflowService],
})
export class WorkflowModule {}
