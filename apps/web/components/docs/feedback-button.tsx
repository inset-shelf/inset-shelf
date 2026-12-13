import { Bug01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

/** The docs' "Send feedback" page leads with this, so the form is one click away. */
export const FeedbackButton = () => (
  <a
    href="/feedback"
    className="bg-fd-primary text-fd-primary-foreground inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium no-underline transition-opacity hover:opacity-90"
  >
    <HugeiconsIcon icon={Bug01Icon} size={18} aria-hidden="true" />
    Open the feedback page
  </a>
);
