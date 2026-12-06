-- The feedback inbox: every submission from /feedback, kept for good (no clean-up),
-- so feedback can be followed over time. Triage writes what it did with each entry.
CREATE TABLE feedback (
  -- Increases with every entry; the inbox API pages with ?after=<seq>.
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  -- good, okay, bad, or NULL when the person only wrote text.
  face TEXT CHECK (face IN ('good', 'okay', 'bad')),
  notes TEXT NOT NULL DEFAULT '',
  app_version TEXT,
  os TEXT,
  channel TEXT CHECK (channel IN ('stable', 'nightly')),
  -- A JSON array of feedback codes (FB-XXXX) the app sent along.
  codes TEXT NOT NULL DEFAULT '[]',
  -- new: not triaged yet. digested: in a digest, waiting for /apply.
  -- linked: became or joined an issue. ignored: read, no action. noise: spam, empty or unclear.
  triage_status TEXT NOT NULL DEFAULT 'new'
    CHECK (triage_status IN ('new', 'digested', 'linked', 'ignored', 'noise')),
  theme TEXT,
  -- e.g. levinbaenninger/inset-shelf#151
  linked_issue TEXT,
  triaged_at TEXT
);

CREATE INDEX feedback_triage_status ON feedback (triage_status, seq);
CREATE INDEX feedback_created_at ON feedback (created_at);
