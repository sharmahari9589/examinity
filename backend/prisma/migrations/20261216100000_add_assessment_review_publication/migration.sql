ALTER TABLE assessment.assessment_versions
  ADD COLUMN workflow_reference_id uuid,
  ADD COLUMN submitted_at timestamptz,
  ADD COLUMN approved_at timestamptz,
  ADD COLUMN published_at timestamptz;

CREATE TABLE assessment.assessment_publication_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES assessment.assessments(id) ON DELETE RESTRICT,
  version_id uuid NOT NULL UNIQUE REFERENCES assessment.assessment_versions(id) ON DELETE RESTRICT,
  status varchar(20) NOT NULL DEFAULT 'SCHEDULED',
  scheduled_at timestamptz,
  published_at timestamptz,
  published_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assessment_publications_status_scheduled_idx
  ON assessment.assessment_publication_records(status, scheduled_at);
