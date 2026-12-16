-- Update counts, kept without anything about the person: one row per UTC day,
-- version the app was on, version it downloaded, channel and build, counted up
-- when the app reports a finished update download. No IP address, user agent,
-- cookie or identifier is stored.
CREATE TABLE update_counts (
  day TEXT NOT NULL,
  from_version TEXT NOT NULL,
  to_version TEXT NOT NULL,
  channel TEXT NOT NULL,
  os TEXT NOT NULL,
  arch TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, from_version, to_version, channel, os, arch)
);
