// Shared helpers for the feedback triage scripts. Node 22+, no dependencies.
import { readFileSync } from "node:fs";

export const config = JSON.parse(
  readFileSync(new URL("../config.json", import.meta.url), "utf-8")
);

export const need = (name) => {
  const value = process.env[name];

  if (value === undefined || value === "") {
    throw new Error(`${name} is not set.`);
  }

  return value;
};

/** Calls the feedback inbox on the Inset site with the inbox token. */
export const inbox = async (path, init = {}) => {
  const response = await fetch(`${config.inboxUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${need("FEEDBACK_INBOX_TOKEN")}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });

  if (!response.ok) {
    throw new Error(
      `Inbox ${path}: ${response.status} ${await response.text()}`
    );
  }

  return await response.json();
};

/** Calls the GitHub REST API with `token`. */
export const github = async (token, path, init = {}) => {
  const response = await fetch(`https://api.github.com/${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...init.headers,
    },
  });

  if (!response.ok) {
    throw new Error(
      `GitHub ${path}: ${response.status} ${await response.text()}`
    );
  }

  return response.status === 204 ? null : await response.json();
};

const DATA_START = "<!-- digest-data:";
const DATA_END = ":digest-data -->";

/** The digest's proposals, kept in the issue body as base64 JSON inside a comment. */
export const embed = (data) =>
  `${DATA_START}${Buffer.from(JSON.stringify(data)).toString("base64")}${DATA_END}`;

export const extract = (body) => {
  const start = body.indexOf(DATA_START);
  const end = body.indexOf(DATA_END);

  if (start === -1 || end === -1) {
    throw new Error("The digest issue has no digest data.");
  }

  return JSON.parse(
    Buffer.from(body.slice(start + DATA_START.length, end), "base64").toString(
      "utf-8"
    )
  );
};
