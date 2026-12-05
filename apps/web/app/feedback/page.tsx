import type { Metadata } from "next";

import { FeedbackForm } from "@/components/feedback-form";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Feedback · Inset Shelf",
  description: "Tell the Inset Shelf team what works and what doesn’t.",
  robots: { index: false },
};

// Inset's Send Feedback opens this page with the app's version and OS filled in.
// Nothing reaches us until the person presses Send Feedback here.
const Feedback = () => (
  <LegalPage title="Send feedback" updated={null}>
    <p>
      Tell us what works, what gets in your way and what you miss. We read
      everything, and it decides what we build next.
    </p>
    <FeedbackForm />
    <p className="text-muted-foreground mt-10 text-[15px]">
      Your feedback is kept so we can see how Inset changes over time. To have
      it deleted, see <a href="/privacy#feedback">Privacy</a>.
    </p>
  </LegalPage>
);

export default Feedback;
