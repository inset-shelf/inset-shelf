// /apply on a digest issue: carries out exactly the ticked proposals in the
// target repo (new issues with all properties, or comments), records the
// linked issue in the inbox, and reports back on the digest.
import { config, embed, extract, github, inbox, need } from "./lib.mjs";

const token = need("GITHUB_TOKEN");
const target = need("INSET_SHELF_TOKEN");
const repo = need("GITHUB_REPOSITORY");
const number = need("DIGEST_ISSUE");

const digest = await github(token, `repos/${repo}/issues/${number}`);
const { themes } = extract(digest.body);
const ticked = [...digest.body.matchAll(/^- \[[xX]\] <!-- p:(\d+) -->/gmu)].map(
  (match) => Number(match[1])
);

const codesLine = (codes) =>
  codes.length > 0 ? `\n\nFeedback codes: ${codes.join(", ")}` : "";

// Progress is saved into the digest after every write, so a retry after a
// failure resumes where it stopped instead of opening a second issue or comment.
// Each save reads the digest again and keeps its text, so a box ticked while
// this runs isn't undone; only the embedded data changes.
const save = async () => {
  const current = await github(token, `repos/${repo}/issues/${number}`);
  const prefix = current.body.slice(
    0,
    current.body.indexOf("<!-- digest-data:")
  );

  await github(token, `repos/${repo}/issues/${number}`, {
    body: JSON.stringify({ body: `${prefix}${embed({ themes })}` }),
    method: "PATCH",
  });
};

const notesLine = (theme, more) =>
  `_${more ? `${theme.count} more` : `From ${theme.count}`} feedback ${theme.count === 1 ? "note" : "notes"} (🙂 ${theme.faces.good} · 😐 ${theme.faces.okay} · 🙁 ${theme.faces.bad})._`;

for (const index of ticked) {
  const theme = themes[index];

  if (theme === undefined || theme.applied === true) {
    continue;
  }

  // A proposal whose public write went through but whose checkpoint failed
  // can't be detected here; that window is one PATCH long.

  const { proposal } = theme;
  theme.progress ??= {};
  const { progress } = theme;

  if (proposal.kind === "new-issue") {
    if (progress.issue === undefined) {
      const issue = await github(target, `repos/${config.targetRepo}/issues`, {
        body: JSON.stringify({
          body: `${proposal.body}${codesLine(theme.codes)}\n\n${notesLine(theme, false)}`,
          labels: proposal.labels,
          title: proposal.title,
          type: proposal.type,
        }),
        method: "POST",
      });
      progress.issue = issue.number;
      progress.url = issue.html_url;
      await save();
    }

    if (progress.fields !== true) {
      // POST sets only these two fields and leaves any others on the issue alone.
      await github(
        target,
        `repos/${config.targetRepo}/issues/${progress.issue}/issue-field-values`,
        {
          body: JSON.stringify({
            issue_field_values: [
              {
                field_id: config.issueFields.Priority,
                value: proposal.priority,
              },
              { field_id: config.issueFields.Effort, value: proposal.effort },
            ],
          }),
          method: "POST",
        }
      );
      progress.fields = true;
      await save();
    }

    progress.link = `${config.targetRepo}#${progress.issue}`;
    progress.line = `- Opened ${progress.url} (${theme.title})`;
  } else if (proposal.kind === "comment") {
    if (progress.url === undefined) {
      const comment = await github(
        target,
        `repos/${config.targetRepo}/issues/${proposal.issue}/comments`,
        {
          body: JSON.stringify({
            body: `${proposal.body}${codesLine(theme.codes)}\n\n${notesLine(theme, true)}`,
          }),
          method: "POST",
        }
      );
      progress.url = comment.html_url;
      await save();
    }

    progress.link = `${config.targetRepo}#${proposal.issue}`;
    progress.line = `- Commented ${progress.url} (${theme.title})`;
  } else {
    progress.line = `- Ignored: ${theme.title}`;
  }

  // Setting the same status again is harmless, so this step needs no checkpoint of its own.
  await inbox("/triage", {
    body: JSON.stringify({
      entries: theme.entryIds.map((id) =>
        progress.link === undefined
          ? { id, status: "ignored", theme: theme.title }
          : { id, issue: progress.link, status: "linked", theme: theme.title }
      ),
    }),
    method: "POST",
  });
  theme.applied = true;
  await save();
}

// Report every applied proposal whose result hasn't reached the digest yet,
// including ones from an earlier run whose reply failed.
const done = themes
  .filter(
    (theme) => theme.applied === true && theme.progress?.reported !== true
  )
  .map((theme) => theme.progress.line);

await github(token, `repos/${repo}/issues/${number}/comments`, {
  body: JSON.stringify({
    body: done.length === 0 ? "Nothing new was ticked." : done.join("\n"),
  }),
  method: "POST",
});

for (const theme of themes) {
  if (theme.applied === true) {
    theme.progress.reported = true;
  }
}

await save();
