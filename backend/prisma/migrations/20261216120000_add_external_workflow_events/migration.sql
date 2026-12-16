CREATE TABLE IF NOT EXISTS cms.cms_external_workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_type varchar(80) NOT NULL,
  resource_id uuid NOT NULL,
  workflow_type varchar(80) NOT NULL,
  state varchar(40) NOT NULL,
  assigned_to_user_id uuid,
  submitted_by_user_id uuid NOT NULL,
  submitted_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(resource_type, resource_id)
);
CREATE INDEX IF NOT EXISTS cms_external_workflows_state_assignee_idx
  ON cms.cms_external_workflows(state, assigned_to_user_id);

CREATE TABLE cms.cms_external_workflow_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id uuid NOT NULL REFERENCES cms.cms_external_workflows(id) ON DELETE RESTRICT,
  event_type varchar(40) NOT NULL,
  previous_state varchar(40),
  next_state varchar(40),
  actor_user_id uuid NOT NULL,
  comments text,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX cms_external_workflow_events_timeline_idx
  ON cms.cms_external_workflow_events(workflow_id, created_at);
