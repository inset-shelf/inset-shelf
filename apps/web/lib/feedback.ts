// What a feedback submission may hold. The /feedback page and the Worker that
// stores it (worker/feedback.ts) both check against these rules.
import { z } from "zod";

export const FACES = ["good", "okay", "bad"] as const;

export type Face = (typeof FACES)[number];

export const FACE_LABELS: Readonly<
  Record<Face, { readonly emoji: string; readonly label: string }>
> = {
  bad: { emoji: "🙁", label: "Not great" },
  good: { emoji: "🙂", label: "Good" },
  okay: { emoji: "😐", label: "Okay" },
};

export const CHANNELS = ["stable", "nightly"] as const;

export type Channel = (typeof CHANNELS)[number];

export const MAX_NOTES = 8000;

const MAX_CODES = 50;

/** A feedback code the app makes for each note it sends, e.g. FB-7K3Q. */
const CODE = /^FB-[A-Z0-9]{4,8}$/u;

/** The codes that look like feedback codes, at most 50, each once; anything else is dropped. */
export const CodesSchema = z
  .union([z.string().transform((list) => list.split(",")), z.array(z.string())])
  .catch([])
  .transform((list) =>
    [
      ...new Set(
        list
          .map((code) => code.trim().toUpperCase())
          .filter((code) => CODE.test(code))
      ),
    ].slice(0, MAX_CODES)
  );

/** The app's details: dropped, not refused, when they don't look like what the app sends. */
const VersionSchema = z
  .string()
  .regex(/^[\w.+-]{1,64}$/u)
  .nullable()
  .catch(null);

const OsSchema = z
  .string()
  .regex(/^[\w .()+-]{1,64}$/u)
  .nullable()
  .catch(null);

export const FaceSchema = z.enum(FACES).nullable().catch(null);

export const ChannelSchema = z.enum(CHANNELS).nullable().catch(null);

/** A submission: a face or some text is required. */
export const FeedbackSchema = z
  .object({
    channel: ChannelSchema,
    codes: CodesSchema,
    face: FaceSchema,
    notes: z
      .string()
      .trim()
      .max(
        MAX_NOTES,
        `Please keep it under ${MAX_NOTES.toLocaleString("en")} characters.`
      )
      .default(""),
    os: OsSchema,
    version: VersionSchema,
  })
  .refine((feedback) => feedback.notes !== "" || feedback.face !== null, {
    message: "Pick a face or write a few words.",
  });

export type Feedback = z.infer<typeof FeedbackSchema>;

/** What the app put in Send Feedback's link: /feedback?v=…&os=…&channel=…&face=…&notes=…&codes=… */
export const FeedbackLinkSchema = z.object({
  channel: ChannelSchema,
  codes: CodesSchema,
  face: FaceSchema,
  notes: z
    .string()
    .catch("")
    .default("")
    .transform((notes) => notes.slice(0, MAX_NOTES)),
  os: OsSchema,
  v: VersionSchema,
});

export type FeedbackLink = z.infer<typeof FeedbackLinkSchema>;
