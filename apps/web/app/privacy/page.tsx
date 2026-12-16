import type { Metadata } from "next";

import { LegalPage } from "@/components/legal-page";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy · Inset Shelf",
  description:
    "What the Inset Shelf website and app do with your data: no cookies, no analytics, items kept on your computer.",
};

const Privacy = () => (
  <LegalPage title="Privacy" updated="16 December 2026">
    <p>
      This notice explains what personal data the Inset Shelf website and the
      Inset Shelf app process, in line with the Swiss Federal Act on Data
      Protection (revDSG). The short version: the website has no cookies and no
      tracking of visitors, it only counts downloads and updates without
      recording who made them, the app keeps your items on your own computer,
      and feedback is stored only when you send it yourself.
    </p>

    <h2>Who is responsible</h2>
    <p>
      Levin Bänninger, <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      Write to this address for any question or request about your data.
    </p>

    <h2>Visiting this website</h2>
    <p>
      The site is a set of static pages served by Cloudflare Workers
      (Cloudflare, Inc.). To deliver a page, Cloudflare processes the standard
      data every web request carries, such as your IP address, your browser’s
      user agent, the address you asked for and the time, and keeps it in its
      logs. Cloudflare may process this data outside Switzerland, including in
      the United States. Its{" "}
      <a href="https://www.cloudflare.com/privacypolicy/">privacy policy</a>{" "}
      applies to that processing.
    </p>
    <ul>
      <li>The site sets no cookies and uses no local storage.</li>
      <li>
        There is no analytics script, no tracking pixel and no advertising.
      </li>
      <li>
        <strong>Download counts.</strong> The download buttons point to this
        site, which adds one to a counter and then sends you on to the file on
        GitHub. The counter holds only the day, the app version, the operating
        system and the processor type of the build you chose (and whether it was
        an installer or a zip). It stores no IP address, user agent, referrer,
        cookie or identifier, so a count cannot be traced back to you. It is
        kept for statistics and is read only by us. GitHub, which serves the
        file itself, also keeps its own total per file and sees your request
        like any download.
      </li>
      <li>
        Fonts, icons and scripts come from this site itself. The pages make no
        requests to Google Fonts or any other outside service.
      </li>
      <li>
        The docs search runs in your browser, from an index downloaded from this
        site. What you type is not sent anywhere.
      </li>
      <li>
        The <a href="#feedback">feedback page</a> is the exception: it loads
        Cloudflare Turnstile and keeps what you send. See below.
      </li>
      <li>
        The shelf at the top of the home page works in your browser tab only.
        When you tap Shift twice, it reads the text you selected and shows it
        there; nothing is sent or stored, and it is gone when you reload. The
        Copy with Details button writes its sample text to your clipboard only
        when you click it.
      </li>
    </ul>

    <h2 id="feedback">Feedback you send</h2>
    <p>
      The <a href="/feedback">feedback page</a> is the one part of this site
      that keeps what you send. When you press Send Feedback, it stores the face
      you picked, the text you wrote and, if you came from the app, the app’s
      version, your system’s version, your update channel and the random
      feedback code the app gives each Send. A code points to nobody: only your
      copy of the app knows which codes are yours. When a change ships because
      of a note, the release notes list its code, and your app marks that change
      “You asked for this” without asking anyone. Each note is stored as its own
      entry with its code, and the entries of one Send share the code, the face
      and a random id that groups them. It stores no name, no email and no IP
      address. The app adds nothing from your shelf, and sends nothing itself:
      it only opens the page.
    </p>
    <ul>
      <li>
        The feedback is stored in a database at Cloudflare (Cloudflare D1), next
        to this site.
      </li>
      <li>
        Before it is stored, Cloudflare Turnstile checks that a person, not a
        bot, sent it. The page loads Turnstile from{" "}
        <code>challenges.cloudflare.com</code>, which processes your IP address
        and details about your browser for that check under Cloudflare’s{" "}
        <a href="https://www.cloudflare.com/turnstile-privacy-policy/">
          Turnstile privacy addendum
        </a>
        .
      </li>
      <li>
        Twice a week, an automated job in a private GitHub repository of the
        team (GitHub, Inc.) reads new feedback and has an AI agent group similar
        notes and suggest what to do about them. The agent is{" "}
        <a href="https://pullfrog.com/privacy">Pullfrog</a> (Pullfrog, Inc.,
        United States), which sends the feedback to OpenAI (OpenAI, L.L.C.,
        United States) under the team’s business plan. Neither may train models
        on it; OpenAI keeps it for a limited time as its{" "}
        <a href="https://openai.com/enterprise-privacy/">
          business data policy
        </a>{" "}
        describes, longer only for abuse checks or legal reasons. The resulting
        summary stays in that private repository; nothing is published at this
        step.
      </li>
      <li>
        Only after the team has read those suggestions and approved them can a
        summary of what many people wrote, without your text, become a public
        issue on GitHub. Your own words are quoted there only if they are
        harmless and needed.
      </li>
      <li>
        Feedback is kept with no end date, so we can follow how it changes from
        version to version. To have yours deleted, write to{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with roughly
        when you sent it and what it said.
      </li>
    </ul>

    <h2>Downloads</h2>
    <p>
      Downloads and update checks are served by GitHub (GitHub, Inc.). A
      download button first reaches this site, which forwards it to the file on
      GitHub. From there, GitHub processes your request under the{" "}
      <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">
        GitHub Privacy Statement
      </a>
      .
    </p>

    <h2>The Inset Shelf app</h2>
    <p>
      The app has no account. Your items, images, files and settings stay on
      your computer:
    </p>
    <ul>
      <li>
        The shelf is one file, <code>shelf.json</code>, with images and files in
        an <code>attachments</code> folder and the settings in{" "}
        <code>settings.json</code> next to it. Once you drag the shelf,{" "}
        <code>shelf-place.json</code> there keeps where you left it on screen.
        What you tell setup about your work and your IDE is kept in{" "}
        <code>settings.json</code> too, only to choose your shortcuts, and is
        never sent anywhere.
      </li>
      <li>
        Next to it, <code>shelf.json.prev</code> keeps the shelf as it was
        before the last save, so an item you deleted stays there until the next
        save, and its images and files until the app starts after that. If the
        shelf file is damaged, the app moves it aside as{" "}
        <code>shelf.unreadable-&lt;date&gt;.json</code> and starts a new one. If
        it can’t open or move the file at all, it leaves the file as it is and
        doesn’t save changes to the shelf that session, though files you drop
        and images you paste can still be copied into <code>attachments</code>.
      </li>
      <li>
        On macOS they are in{" "}
        <code>~/Library/Application Support/Inset Shelf</code>, on Windows in{" "}
        <code>%APPDATA%\Inset Shelf</code>.
      </li>
      <li>
        To save where an item came from, the app reads the app, window title and
        page address of the window in front, only with the permissions you
        granted. Quick Capture reads them each time it opens, with or without a
        selection, and a screenshot card when it shows; they are saved only with
        a note or screenshot you keep them on. That stays in the same file.
      </li>
    </ul>
    <p>What the app can reach, and why:</p>
    <ul>
      <li>
        <strong>Accessibility (macOS).</strong> Double Shift listens for Shift
        system-wide. Only Shift is acted on; other keys reset the detector and
        are never stored. The app copies your selection and reads the title,
        page address and file path of the window in front.
      </li>
      <li>
        <strong>Screen Recording (macOS).</strong> Window titles and window
        links. Pictures of other windows are used only in the window picker.
      </li>
      <li>
        <strong>Automation (macOS).</strong> Safari, Chrome and other browsers
        are asked for the page address of the window an item came from.
      </li>
      <li>
        <strong>Window links (Windows).</strong> When you link a window, the app
        reads a browser window&apos;s page address through Windows UI
        Automation, and the command line of the window&apos;s program to find
        the file it was opened with. Only the page address and file path are
        kept, with the link. To reopen a linked window, the app looks for it
        among the open windows by its program and title, and brings it to the
        front.
      </li>
      <li>
        <strong>Desktop and Documents folders (macOS).</strong> Only for
        screenshot cards, which are off by default.
      </li>
      <li>
        <strong>Clipboard.</strong> Double Shift saves your clipboard, copies
        the selection, reads it and puts the clipboard back. Contents that a
        password manager marks as private (concealed or transient on macOS,
        excluded from history on Windows) are never read, kept or rewritten, and
        a selection copied with those marks is not captured. Screenshot cards,
        when turned on, watch the clipboard for screenshots and ignore such
        items. On Windows, while Quick Capture waits for a screenshot you take
        from it, and for a few seconds after, the app notes which program makes
        each change of the clipboard, never what was copied, to tell your snip
        from another copy. It keeps at most eight of these notes, in memory
        only, and forgets them when those few seconds end.
      </li>
      <li>
        <strong>Other apps’ chat files.</strong> Off by default. If you turn on
        “Look up chat titles and links” in Settings, the app reads{" "}
        <code>~/.codex/session_index.jsonl</code> (ChatGPT desktop) and T3
        Code’s database under <code>~/.t3/userdata</code> to name a chat and
        reopen it. Nothing is sent anywhere.
      </li>
      <li>
        <strong>Open at Login.</strong> Only if you turn it on. On Windows, the
        app reads whether Startup apps has it turned off, and after an update it
        may ask once whether to turn it back on. It changes nothing unless you
        answer Turn On.
      </li>
    </ul>
    <p>
      The app has no telemetry, analytics or crash reporting beyond the
      anonymous update count described below. It connects to the internet in
      these cases only:
    </p>
    <ul>
      <li>
        <strong>Updates.</strong> When the app starts, every hour while it runs,
        when you check for updates and when you change the update channel in
        Settings: the app asks GitHub (GitHub, Inc.), where the releases are
        published, for the latest release on your channel and downloads it from
        there only when you choose to. That is a newer build, or, when you
        switch from Nightly back to Stable, the latest stable build, which can
        be older. GitHub sees the request, including your IP address. A copy run
        from a portable zip doesn’t check.
      </li>
      <li>
        <strong>Update counts.</strong> When an update you chose has finished
        downloading, the app tells this site once, so we can count how many
        installs update. The message holds only the version you ran, the version
        you got, its channel (Stable or Nightly), your operating system and your
        processor type. The site adds one to a counter for that day and stores
        nothing else: no IP address, user agent, cookie or identifier, so a
        count cannot be traced back to you. Update checks are not counted, and
        if the message fails, the update is not affected.
      </li>
      <li>
        <strong>Links you open.</strong> Opening an item’s page or a link in a
        note hands it to your browser or to the app it belongs to.
      </li>
      <li>
        <strong>Send Feedback.</strong> Opens the{" "}
        <a href="#feedback">feedback page</a> in your browser with the app’s
        version, your system’s version and your update channel in its address. A
        random feedback code goes after the <code>#</code> in that address, a
        part your browser never sends to a server; the page fills it into the
        form, removes it from the address and keeps it only in that browser tab
        until you send it or close it. The app keeps only the codes it sent, in{" "}
        <code>feedback.json</code> next to the shelf, never what you wrote.
        Notes an earlier version kept with <code>#feedback</code> go into the
        form the same way at the next Send Feedback, and then only their codes
        stay. The app sends nothing itself; the page sends your feedback only
        when you press Send Feedback there.
      </li>
    </ul>

    <p>
      Your items are stored as plain files, which disk encryption (FileVault,
      BitLocker) covers. The app does not encrypt them itself. Screenshot cards
      are off by default.
    </p>

    <h2>Your rights</h2>
    <p>
      Under the revDSG you can ask what data about you is processed, and have it
      corrected or deleted. This website keeps no data about you itself apart
      from feedback you sent; for the request logs, Cloudflare is the place to
      ask. To delete everything the app stored, quit it and delete its folder
      named above, with these copies. Write to{" "}
      <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with any request.
    </p>

    <h2>Changes</h2>
    <p>
      If the website or the app starts to handle data differently, this page
      changes with it, and the date at the top moves.
    </p>
  </LegalPage>
);

export default Privacy;
