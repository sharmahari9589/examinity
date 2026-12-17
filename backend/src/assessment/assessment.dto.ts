import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from "class-validator";

export const assessmentTypes = [
  "PRACTICE",
  "TOPIC_TEST",
  "CHAPTER_TEST",
  "SUBJECT_TEST",
  "SECTIONAL_TEST",
  "MOCK",
  "TEST_SERIES",
  "PYQ_TEST",
  "QUIZ",
  "SCHOLARSHIP_TEST",
  "SIMULATION",
] as const;

export class CreateAssessmentDto {
  @IsString() code!: string;
  @IsString() title!: string;
  @IsOptional() @IsString() description?: string;
  @IsIn(assessmentTypes) assessmentType!: (typeof assessmentTypes)[number];
  @IsOptional() @IsUUID() examId?: string;
  @IsOptional() @IsUUID() examCycleId?: string;
  @IsOptional() @IsString() productKey?: string;
  @IsOptional() @IsString() scopeType?: string;
  @IsOptional() @IsUUID() scopeId?: string;
}
export class UpdateAssessmentDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsUUID() examId?: string;
  @IsOptional() @IsUUID() examCycleId?: string;
  @IsOptional() @IsString() productKey?: string;
}
export class ListAssessmentsDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize = 20;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsIn(assessmentTypes) assessmentType?: string;
  @IsOptional() @IsUUID() examId?: string;
  @IsOptional() @IsUUID() examCycleId?: string;
}
export class CreateVersionDto {
  @IsOptional() @IsUUID() sourceVersionId?: string;
  @IsOptional() @IsString() changeSummary?: string;
}
export class SettingsDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) durationSeconds?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxAttempts?: number;
  @IsOptional() @IsBoolean() randomizeQuestions?: boolean;
  @IsOptional() @IsBoolean() randomizeOptions?: boolean;
  @IsOptional() @IsBoolean() allowPause?: boolean;
  @IsOptional() @IsBoolean() allowNavigation?: boolean;
  @IsOptional() @IsBoolean() allowBackNavigation?: boolean;
  @IsOptional() @IsBoolean() showResultImmediately?: boolean;
  @IsOptional() @IsDateString() resultReleaseAt?: string;
  @IsOptional() @IsDateString() availableFrom?: string;
  @IsOptional() @IsDateString() availableUntil?: string;
}
export class CreateSectionDto {
  @IsString() code!: string;
  @IsString() title!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) displayOrder?: number;
  @IsOptional() @IsIn(["FIXED", "RANDOM"]) questionSelectionMode?: string;
  @IsOptional() @IsObject() selectionFilters?: Record<string, unknown>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) questionCount?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) durationSeconds?: number;
  @IsOptional() @Type(() => Number) marksPerQuestion?: number;
  @IsOptional() @Type(() => Number) negativeMarksPerQuestion?: number;
  @IsOptional() @IsString() scoringMethod?: string;
}
export class UpdateSectionDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) displayOrder?: number;
  @IsOptional() @IsIn(["FIXED", "RANDOM"]) questionSelectionMode?: string;
  @IsOptional() @IsObject() selectionFilters?: Record<string, unknown>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) questionCount?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) durationSeconds?: number;
  @IsOptional() @Type(() => Number) marksPerQuestion?: number;
  @IsOptional() @Type(() => Number) negativeMarksPerQuestion?: number;
  @IsOptional() @IsString() scoringMethod?: string;
}
export class ReorderSectionsDto {
  @IsArray() @IsUUID("4", { each: true }) sectionIds!: string[];
}
export class AddQuestionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => QuestionReferenceDto)
  questions!: QuestionReferenceDto[];
}
export class QuestionReferenceDto {
  @IsUUID() questionId!: string;
  @IsUUID() questionVersionId!: string;
  @IsString() languageCode!: string;
}
export class UpdateAssessmentQuestionDto {
  @IsOptional() @Type(() => Number) marks?: number;
  @IsOptional() @Type(() => Number) negativeMarks?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) displayOrder?: number;
}
export class RandomSelectionDto {
  @IsIn(["RANDOM"]) mode!: "RANDOM";
  @Type(() => Number) @IsInt() @Min(1) questionCount!: number;
  @IsOptional() @IsObject() filters?: Record<string, unknown>;
}
export class QuestionCandidatesDto {
  @IsOptional() @IsString() query?: string;
  @IsOptional() @IsString() question_type?: string;
  @IsOptional() @IsString() difficulty?: string;
  @IsOptional() @IsString() language_code?: string;
  @IsOptional() @IsUUID() exam_id?: string;
  @IsOptional() @IsUUID() exam_cycle_id?: string;
  @IsOptional() @IsUUID() subject_id?: string;
  @IsOptional() @IsUUID() topic_id?: string;
  @IsOptional() @IsUUID() chapter_id?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1800) @Max(3000) year?: number;
  @IsOptional() @IsString() tag?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize = 25;
}

export class SubmitAssessmentReviewDto {
  @IsOptional() @IsString() comments?: string;
}
export class AssessmentWorkflowActionDto {
  @IsIn(["APPROVE", "REQUEST_CHANGES", "REJECT"]) action!: "APPROVE" | "REQUEST_CHANGES" | "REJECT";
  @IsOptional() @IsString() comments?: string;
}
export class PublishAssessmentDto {
  @IsUUID() versionId!: string;
  @IsOptional() @IsDateString() scheduledAt?: string;
}
export class ArchiveAssessmentDto {
  @IsOptional() @IsString() reason?: string;
}
