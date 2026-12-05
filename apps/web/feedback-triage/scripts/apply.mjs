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

const done = [];

for (const index of ticked) {
  const theme = themes[index];

  if (theme === undefined || theme.applied === true) {
    continue;
  }

  const { proposal } = theme;
  let link = null;

  if (proposal.kind === "new-issue") {
    const issue = await github(target, `repos/${config.targetRepo}/issues`, {
      body: JSON.stringify({
        body: `${proposal.body}${codesLine(theme.codes)}\n\n_From ${theme.count} feedback ${theme.count === 1 ? "note" : "notes"} (🙂 ${theme.faces.good} · 😐 ${theme.faces.okay} · 🙁 ${theme.faces.bad})._`,
        labels: proposal.labels,
        title: proposal.title,
        type: proposal.type,
      }),
      method: "POST",
    });

    await github(
      target,
      `repos/${config.targetRepo}/issues/${issue.number}/issue-field-values`,
      {
        body: JSON.stringify({
          issue_field_values: [
            { field_id: config.issueFields.Priority, value: proposal.priority },
            { field_id: config.issueFields.Effort, value: proposal.effort },
          ],
        }),
        method: "POST",
      }
    );
    link = `${config.targetRepo}#${issue.number}`;
    done.push(`- Opened ${issue.html_url} (${theme.title})`);
  } else if (proposal.kind === "comment") {
    const comment = await github(
      target,
      `repos/${config.targetRepo}/issues/${proposal.issue}/comments`,
      {
        body: JSON.stringify({
          body: `${proposal.body}${codesLine(theme.codes)}\n\n_${theme.count} more feedback ${theme.count === 1 ? "note" : "notes"} (🙂 ${theme.faces.good} · 😐 ${theme.faces.okay} · 🙁 ${theme.faces.bad})._`,
        }),
        method: "POST",
      }
    );
    link = `${config.targetRepo}#${proposal.issue}`;
    done.push(`- Commented ${comment.html_url} (${theme.title})`);
  } else {
    done.push(`- Ignored: ${theme.title}`);
  }

  await inbox("/triage", {
    body: JSON.stringify({
      entries: theme.entryIds.map((id) =>
        link === null
          ? { id, status: "ignored", theme: theme.title }
          : { id, issue: link, status: "linked", theme: theme.title }
      ),
    }),
    method: "POST",
  });
  theme.applied = true;
}

await github(token, `repos/${repo}/issues/${number}/comments`, {
  body: JSON.stringify({
    body: done.length === 0 ? "Nothing new was ticked." : done.join("\n"),
  }),
  method: "POST",
});

// Applied proposals are marked in the embedded data, so a second /apply skips them.
const marker = digest.body.slice(digest.body.indexOf("<!-- digest-data:"));
await github(token, `repos/${repo}/issues/${number}`, {
  body: JSON.stringify({
    body: digest.body.replace(marker, embed({ themes })),
  }),
  method: "PATCH",
});
