"use client";

import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import {
  FACE_LABELS,
  FACES,
  FeedbackLinkSchema,
  MAX_NOTES,
} from "@/lib/feedback";
import type { Face, FeedbackLink } from "@/lib/feedback";
import { CONTACT_EMAIL } from "@/lib/site";
import { useBrowserValue } from "@/lib/use-browser-value";

// Turnstile's public site key, set as a build variable. Local builds use
// Cloudflare's test key, which always passes.
const SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ??
  (process.env.NODE_ENV === "development" ? "1x00000000000000000000AA" : "");

const TURNSTILE_SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface Turnstile {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    }
  ) => string;
  reset: (widget: string) => void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Send Feedback's link, read once the page is in the browser. */
let link: FeedbackLink | null = null;

/**
 * Where this tab keeps the notes and their codes while the form is open, so a
 * reload (say, to retry the bot check) doesn't lose them. sessionStorage
 * stays in the browser and ends with the tab.
 */
const DRAFT_KEY = "inset-feedback-notes";

const CODES_KEY = "inset-feedback-codes";

const keep = (key: string, value: string | null): void => {
  try {
    if (value === null) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Storage blocked: the notes still show until the tab is reloaded.
  }
};

const kept = (key: string): string | undefined => {
  try {
    return window.sessionStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
};

/**
 * Send Feedback's link, read once. The app's version, OS and channel come in
 * the query; the person's notes and their feedback codes come after "#",
 * which browsers never send to a server, and are taken out of the address
 * bar as soon as they are read. They are kept in this tab's sessionStorage,
 * so a reload shows them again.
 */
const readLink = (): FeedbackLink => {
  if (link !== null) {
    return link;
  }

  const { hash, pathname, search } = window.location;
  const fragment = new URLSearchParams(hash.replace(/^#/u, ""));
  const notes = fragment.get("notes");
  const codes = fragment.get("codes");

  if (notes !== null) {
    keep(DRAFT_KEY, notes);
    keep(CODES_KEY, codes);
  }

  link = FeedbackLinkSchema.parse({
    ...Object.fromEntries(new URLSearchParams(search)),
    codes: notes === null ? kept(CODES_KEY) : codes,
    notes: notes ?? kept(DRAFT_KEY),
  });

  if (hash !== "") {
    window.history.replaceState(window.history.state, "", pathname + search);
  }

  return link;
};

/** What the static HTML shows before the browser has read the link. */
const NO_LINK = FeedbackLinkSchema.parse({});

/** Adds Turnstile's script once; `ready` runs when it has loaded. */
const loadTurnstile = (
  ready: (turnstile: Turnstile) => void,
  failed: () => void
) => {
  if (window.turnstile !== undefined) {
    ready(window.turnstile);

    return;
  }

  const script = document.createElement("script");
  script.src = TURNSTILE_SCRIPT;
  script.async = true;
  script.addEventListener("load", () => {
    if (window.turnstile === undefined) {
      failed();
    } else {
      ready(window.turnstile);
    }
  });
  script.addEventListener("error", failed);
  document.head.append(script);
};

const ErrorSchema = z.object({ error: z.string() });

type Status =
  | { readonly kind: "editing" }
  | { readonly kind: "sending" }
  | { readonly kind: "sent" }
  | { readonly kind: "failed"; readonly message: string };

const appLine = (app: FeedbackLink): string | null => {
  const parts = [
    app.v === null ? null : `Inset Shelf ${app.v}`,
    app.channel === "nightly" ? "Nightly" : null,
    app.os,
    app.codes.length === 0 ? null : "a random code for each note",
  ].filter((part) => part !== null);

  return parts.length === 0 ? null : parts.join(" · ");
};

export const FeedbackForm = () => {
  const app = useBrowserValue(readLink, NO_LINK);
  // undefined until the person changes them: until then the link's values show.
  const [pickedFace, setPickedFace] = useState<Face | null | undefined>();
  const [typedNotes, setTypedNotes] = useState<string | undefined>();
  const face = pickedFace === undefined ? app.face : pickedFace;
  const notes = typedNotes ?? app.notes;
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "editing" });
  const widgetRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);

  useEffect(() => {
    const element = widgetRef.current;

    if (SITE_KEY === "" || element === null || widgetId.current !== null) {
      return;
    }

    loadTurnstile(
      (turnstile) => {
        widgetId.current = turnstile.render(element, {
          action: "feedback",
          callback: (next) => {
            setToken(next);
          },
          "error-callback": () => {
            setToken("");
          },
          "expired-callback": () => {
            setToken("");
          },
          sitekey: SITE_KEY,
        });
      },
      () => {
        setStatus({
          kind: "failed",
          message:
            "The bot check couldn’t load. Turn off a blocker for this page, or send it by email.",
        });
      }
    );
  }, []);

  if (SITE_KEY === "") {
    return (
      <p className="mt-8">
        The feedback form isn’t switched on yet. Please send your feedback to{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    );
  }

  if (status.kind === "sent") {
    return (
      <output className="mt-8 block">
        <h2>Thank you, it’s sent</h2>
        <p>
          We read every note. When a change ships because of what you wrote, the
          changelog says so.
        </p>
      </output>
    );
  }

  const send = async () => {
    if (notes.trim() === "" && face === null) {
      setStatus({
        kind: "failed",
        message: "Pick a face or write a few words.",
      });

      return;
    }

    setStatus({ kind: "sending" });

    try {
      const response = await fetch("/api/feedback", {
        body: JSON.stringify({
          channel: app.channel,
          codes: app.codes,
          face,
          notes,
          os: app.os,
          turnstile: token,
          version: app.v,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      if (response.ok) {
        keep(DRAFT_KEY, null);
        keep(CODES_KEY, null);
        setStatus({ kind: "sent" });

        return;
      }

      const reply: unknown = await response.json().catch(() => null);
      const body = ErrorSchema.safeParse(reply);

      setStatus({
        kind: "failed",
        message: body.success
          ? body.data.error
          : "It didn’t send. Try again in a moment.",
      });
    } catch {
      setStatus({
        kind: "failed",
        message: "It didn’t send. Check your connection and try again.",
      });
    }

    // A Turnstile token works once; the next try needs a new one.
    if (widgetId.current !== null) {
      window.turnstile?.reset(widgetId.current);
    }

    setToken("");
  };

  const details = appLine(app);

  return (
    <form
      className="mt-8 grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <fieldset>
        <legend className="font-medium text-neutral-950">
          How’s Inset working for you?
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {FACES.map((value) => (
            <Button
              key={value}
              type="button"
              variant={face === value ? "pressed" : "outline"}
              size="lg"
              aria-pressed={face === value}
              onClick={() => {
                setPickedFace(face === value ? null : value);
              }}
            >
              <span aria-hidden="true">{FACE_LABELS[value].emoji}</span>
              {FACE_LABELS[value].label}
            </Button>
          ))}
        </div>
      </fieldset>

      <label className="grid gap-2">
        <span className="font-medium text-neutral-950">
          What would make it better?{" "}
          <span className="text-muted-foreground font-normal">(optional)</span>
        </span>
        <textarea
          value={notes}
          maxLength={MAX_NOTES}
          rows={8}
          onChange={(event) => {
            setTypedNotes(event.target.value);
            keep(DRAFT_KEY, event.target.value);
          }}
          className="focus-visible:border-ring focus-visible:ring-ring/50 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-[15px] leading-6 text-neutral-900 outline-none focus-visible:ring-3"
        />
      </label>

      <p className="text-muted-foreground text-[15px]">
        {details === null
          ? "Nothing else is sent: no name, no email and nothing from your shelf."
          : `Sent with it: ${details}. Nothing else: no name, no email and nothing from your shelf.`}
      </p>

      <div ref={widgetRef} />

      {status.kind === "failed" && (
        <p role="alert" className="text-destructive">
          {status.message}
        </p>
      )}

      <div>
        <Button
          type="submit"
          size="lg"
          disabled={status.kind === "sending" || token === ""}
          className={cn("px-4")}
        >
          {status.kind === "sending" ? "Sending…" : "Send Feedback"}
        </Button>
      </div>
    </form>
  );
};
