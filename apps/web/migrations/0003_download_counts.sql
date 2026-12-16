-- Download counts, kept without anything about the person: one row per UTC day,
-- release, build and kind of file, counted up by the /download/:target redirect.
-- No IP address, user agent, referrer or cookie is stored.
CREATE TABLE download_counts (
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  os TEXT NOT NULL,
  arch TEXT NOT NULL,
  kind TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, version, os, arch, kind)
);

-- GitHub's own download_count per release asset, read once a day as a
-- cross-check. It also counts the app's auto-updates and direct links.
CREATE TABLE release_asset_snapshots (
  day TEXT NOT NULL,
  tag TEXT NOT NULL,
  asset TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (day, tag, asset)
);
