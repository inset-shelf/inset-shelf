// Writes up to MAX_ENTRIES inbox entries triage hasn't seen yet (status new),
// oldest first, to work/new.json; the rest stay new for the next run. The cap
// keeps the agent's digest small enough to hand from job to job (a step's
// environment variable holds at most 128 KB on Linux). Also writes the target
// repo's open issues to work/issues.json, for the agent to read.
import { mkdirSync, writeFileSync } from "node:fs";

import { config, github, inbox, need } from "./lib.mjs";

mkdirSync("work", { recursive: true });

const MAX_ENTRIES = 300;

const entries = [];
let after = 0;

while (entries.length < MAX_ENTRIES) {
  const page = await inbox(
    `?status=new&limit=${MAX_ENTRIES - entries.length}&after=${after}`
  );
  entries.push(...page.entries);

  if (page.next === null) {
    break;
  }

  after = page.next;
}

const issues = [];

for (let page = 1; ; page += 1) {
  const batch = await github(
    need("GITHUB_TOKEN"),
    `repos/${config.targetRepo}/issues?state=open&per_page=100&page=${page}`
  );
  issues.push(
    ...batch
      .filter((issue) => issue.pull_request === undefined)
      .map(({ body, labels, number, title }) => ({
        body: (body ?? "").slice(0, 1500),
        labels: labels.map((label) => label.name),
        number,
        title,
      }))
  );

  if (batch.length < 100) {
    break;
  }
}

writeFileSync("work/new.json", JSON.stringify(entries, null, 2));
writeFileSync("work/issues.json", JSON.stringify(issues, null, 2));
console.log(`${entries.length} new entries, ${issues.length} open issues.`);

if (process.env.GITHUB_OUTPUT !== undefined) {
  writeFileSync(process.env.GITHUB_OUTPUT, `count=${entries.length}\n`, {
    flag: "a",
  });
}
