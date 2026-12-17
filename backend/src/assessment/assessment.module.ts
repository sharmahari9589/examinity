import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { QuestionConsumersModule } from "../question-bank/consumers/consumers.module";
import { QuestionBankIntegrationsModule } from "../question-bank/integrations/integrations.module";
import { AssessmentController } from "./assessment.controller";
import { AssessmentService } from "./assessment.service";

/** Registers the M5 authoring API and its M4/audit integration boundaries. */
@Module({
  imports: [AuditModule, QuestionConsumersModule, QuestionBankIntegrationsModule],
  controllers: [AssessmentController],
  providers: [AssessmentService],
})
export class AssessmentModule {}
