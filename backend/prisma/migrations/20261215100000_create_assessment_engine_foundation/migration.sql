CREATE SCHEMA IF NOT EXISTS assessment;
CREATE TABLE assessment.assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code varchar(80) NOT NULL UNIQUE, title varchar(250) NOT NULL, description text,
 assessment_type varchar(40) NOT NULL, status varchar(30) NOT NULL DEFAULT 'DRAFT', exam_id uuid, exam_cycle_id uuid,
 product_key varchar(80), scope_type varchar(30) NOT NULL DEFAULT 'EXAM', scope_id uuid,
 current_draft_version_id uuid, current_published_version_id uuid, created_by uuid NOT NULL, updated_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
CREATE INDEX assessments_status_created_idx ON assessment.assessments(status, created_at DESC);
CREATE INDEX assessments_exam_cycle_idx ON assessment.assessments(exam_id, exam_cycle_id);
CREATE TABLE assessment.assessment_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assessment_id uuid NOT NULL REFERENCES assessment.assessments(id) ON DELETE RESTRICT,
 version_number integer NOT NULL, status varchar(30) NOT NULL DEFAULT 'DRAFT', change_summary text,
 duration_seconds integer, max_attempts integer, randomize_questions boolean NOT NULL DEFAULT false,
 randomize_options boolean NOT NULL DEFAULT false, allow_pause boolean NOT NULL DEFAULT false,
 allow_navigation boolean NOT NULL DEFAULT true, allow_back_navigation boolean NOT NULL DEFAULT true,
 show_result_immediately boolean NOT NULL DEFAULT false, result_release_at timestamptz, available_from timestamptz, available_until timestamptz,
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT assessment_versions_assessment_number_key UNIQUE(assessment_id, version_number)
);
CREATE INDEX assessment_versions_assessment_status_idx ON assessment.assessment_versions(assessment_id, status);
CREATE TABLE assessment.assessment_sections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version_id uuid NOT NULL REFERENCES assessment.assessment_versions(id) ON DELETE RESTRICT,
 code varchar(80) NOT NULL, title varchar(250) NOT NULL, display_order integer NOT NULL,
 question_selection_mode varchar(20) NOT NULL DEFAULT 'FIXED', question_count integer, duration_seconds integer,
 marks_per_question numeric(10,3), negative_marks_per_question numeric(10,3), scoring_method varchar(30) NOT NULL DEFAULT 'STANDARD',
 selection_filters jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT assessment_sections_version_code_key UNIQUE(version_id, code), CONSTRAINT assessment_sections_version_order_key UNIQUE(version_id, display_order)
);
CREATE INDEX assessment_sections_version_order_idx ON assessment.assessment_sections(version_id, display_order);
CREATE TABLE assessment.assessment_questions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), section_id uuid NOT NULL REFERENCES assessment.assessment_sections(id) ON DELETE RESTRICT,
 question_id uuid NOT NULL, question_version_id uuid NOT NULL, language_code varchar(20) NOT NULL, display_order integer NOT NULL,
 marks numeric(10,3), negative_marks numeric(10,3), content_snapshot jsonb NOT NULL, answer_snapshot jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT assessment_questions_section_version_key UNIQUE(section_id, question_version_id),
 CONSTRAINT assessment_questions_section_order_key UNIQUE(section_id, display_order)
);
CREATE INDEX assessment_questions_question_version_idx ON assessment.assessment_questions(question_id, question_version_id);
