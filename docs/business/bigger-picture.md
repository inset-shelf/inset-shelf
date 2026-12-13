# Inset: the bigger picture

**Status:** decided. Lorin and Levin went through this proposal in their decision meeting on 9 December 2026 (#126). Where they decided differently from the recommendation, the text below says what was decided, and section 11 lists every decision.

**Decision it feeds:** what Inset is for, what it is not for, and how every feature, issue and website line is judged against that.

## Why this document exists

The last weeks of work drifted toward task management: a **Now** list (#119), Next Steps from checklist lines (#106), due date chips (#109), a **Done** row (#108), a command palette (#110). Each idea is reasonable on its own. Together they push Inset toward a category with thousands of apps that all try to solve "productivity" and that people keep switching between. If Inset becomes one more of them, it loses, because it would compete with tools that have a ten year head start on recurring tasks, projects, sync and mobile apps.

Before we build more, we need answers to a few questions that sit above any single issue:

- What is Inset's goal: a complete workflow, or only context saving?
- What happens to the tasks we capture? Do we export them, keep them, or build our own task workflow?
- How much should people be able to customise their workflow?
- What is our USP?
- How do we actually make people more productive, instead of becoming another app they install and forget?

This document turns those into a fuller list of questions, works through them with several options each, and ends with a recommendation and a set of decisions for the two of us.

---

## 1. What we know today

### The product

Inset is a small side window that docks beside the window you are working in (macOS and Windows 11). Its strongest parts today:

1. **Capture in one step.** Select text anywhere and tap Shift twice. Screenshots get a card to add them. Files drop in. Notes are typed. Quick Capture adds a section and details. Nothing has to be filled in.
2. **Every item knows where it came from.** App, window, page address, code file, ChatGPT/Claude/T3/Codex thread, Notion page. Click the line to go back.
3. **Recall.** Return to a window or page that has open items and a "3 items from here" pill appears.
4. **Copy back out.** Copy, Copy with Link, Copy with Details (Markdown with steps, due date, linked windows), Copy as List, drag out.
5. **Local only.** No account, nothing is uploaded. The privacy page and IT approval depend on that, and #118 kept it true even with a user-chosen storage folder.

Items can grow into small tasks: description, checklist (Next Steps), due date, linked windows, sections, check off, archive.

### The evidence from testing

- 10 of 10 testers captured something. Capture is easy to start.
- **Time saved was not measured.** We have no number for "Inset makes you faster", so we can't claim one.
- Only 4 of 10 found the source and jump-back features useful. The part we consider most distinctive is the part testers valued least, at least in a short test.
- Testers often forgot what else Inset could do (#110), and the shelf jumping beside the front window confused them (#102, #117).
- In interviews, people were fine with continuous capture as long as it "must not go outside". Local-only is a reason IT says yes.

### What research says about the problem we touch

- Interrupted work is common and expensive. In Mark, Gudith and Klocke's study ([The Cost of Interrupted Work](https://www.ics.uci.edu/~gmark/chi08-mark.pdf), CHI 2008) people compensated for interruptions by working faster, at the cost of more stress and frustration.
- For programmers, getting back into a task is slow. Parnin and Rugaber ([Resumption strategies for interrupted programming tasks](https://sites.cc.gatech.edu/reverse/repository/resumptionstrategies.pdf)) found that only about one in ten sessions resumed editing within a minute, and that developers rebuild context by navigating back to the places they had been, and by leaving themselves notes and cues.
- Which interruptions hurt most depends on the task and its state ([Abad et al., 2018](https://arxiv.org/abs/1805.05508)).
- Writing an unfinished goal down, with a plan for it, reduces the intrusive thoughts it causes (Masicampo and Baumeister, "Consider it done!", 2011). That supports the claim that capturing a thought frees your head. It does not support a claim that you get more done.

So the problem space is real: **people lose the thread when they switch, and parking a thought helps them let go of it.** Our job is to own a slice of that problem that task managers don't.

### The landscape

| Category | Examples | What they own | Where Inset differs |
| --- | --- | --- | --- |
| Task managers | Todoist, Things, TickTick, Microsoft To Do, Reminders | Long-lived tasks, projects, recurrence, sync, mobile | They live in their own window. Capture means leaving your work. No idea which window a task belongs to. |
| Issue trackers | Linear, Jira, GitHub Issues | Team work, shared state | Heavy, shared, public. Not for "a thought I had five seconds ago". |
| Notes and knowledge | Notion, Obsidian, Apple Notes (Quick Note), OneNote | Long-term knowledge, documents | Built to keep things forever. Inset is about things you'll deal with soon. |
| Clipboard managers | Paste, Maccy, Ditto, Raycast clipboard history | Everything you copied, automatically | No intent, no "come back to this", no place beside the work. |
| Screen memory | Microsoft Recall, screenpipe (Rewind was shut down after Meta bought Limitless) | Total recall of everything on screen | Records everything. Privacy and IT concerns. Recall has been controversial for exactly that. Inset keeps only what you chose. |
| AI chat and agents | ChatGPT, Claude, Cursor, Codex | Doing the work | They need context handed to them. Inset already collects context with its source and copies it as Markdown. |

Inset sits in a gap between a clipboard manager (too dumb, keeps everything) and a task manager (too heavy, keeps it forever). That gap is the opportunity. It is also why the drift is dangerous: every task feature moves us out of the gap and into the crowded middle.

---

## 2. The questions

Lorin's questions, plus the ones they lead to. Grouped so each group can be decided on its own.

**A. Identity**

1. What job does a person hire Inset for? In one sentence, without the word "productivity".
2. Is Inset a complete workflow, a capture tool, a context tool, or a bridge to other tools?
3. What is the lifespan of a thing on the shelf: minutes, days, or forever?
4. What does "done" mean for the shelf as a whole? Is a full shelf success or failure?

**B. Tasks and where they go**

5. What happens to captured tasks? Do they stay, get exported, or both?
6. If we export, to what, and does that break "uploads nothing"?
7. Should we have our own task workflow at all? If so, where does it stop?
8. What do we do with things nobody acts on?

**C. Users and customisation**

9. Who is the first user we design for: developers working with AI tools, knowledge workers in general, or teams whose IT has to approve tools?
10. How much should people customise? Sections, fields, shortcuts, views, rules?
11. How does Inset fit into a workflow people already have, instead of asking them to adopt ours?

**D. Differentiation**

12. What is our USP, and can a big player copy it in a release?
13. Source and recall are our most distinctive features but scored 4 of 10. Do we fix, demote or drop them?
14. Is local-only a feature we market, or just a constraint?
15. What is our position toward AI tools: neutral, a feeder, or built on them?

**E. Proof**

16. How do we know Inset actually improves anything, when we collect no analytics?
17. What is the one number we want to move?

**F. Focus and business**

18. What do we say no to, explicitly?
19. How does every new issue get checked against the answer?
20. Is there a business model, and does it change any of the above?

Sections 3 to 9 work through these.

---

## 3. What is Inset for? (questions 1 to 4)

Five possible identities. They aren't all exclusive, but one has to lead, because it decides what we build next and what the website says.

### Option A: A task manager that lives beside your window

Make the shelf a full personal task system: projects, priorities, recurring tasks, Today/Upcoming views, reminders, later sync and mobile.

- **For:** People understand the category. Tasks are what testers produced most. The Now list, Next Steps and due dates already point here.
- **Against:** The most crowded category in software, with strong, cheap incumbents. Users already have one, so Inset becomes a second, competing list, and two lists is worse than one. Recurrence, reminders, sync and mobile are each large projects. Local-only makes sync and mobile hard. Nothing here is unique to us.
- **Verdict:** No. This is exactly the drift Lorin noticed.

### Option B: A capture inbox that feeds your real system

Inset catches things fast and with their source, then hands them to the system people already use (Todoist, Things, Linear, GitHub, Notion, Obsidian, an AI chat). Inset is the front door, not the house.

- **For:** No fight with incumbents; we make them better. Clear story: "capture here, keep where you already keep things". Our capture is genuinely better than theirs (no app switch, source included).
- **Against:** An inbox only has value if handoff is effortless, and every target is different. Direct integrations need accounts and APIs, which breaks "uploads nothing". The pure version leaves Inset with little reason to be open all day.
- **Verdict:** Strong as a part, weak alone.

### Option C: A context keeper for the work in front of you

Inset holds the working state of what you are doing right now: the snippets, screenshots, open questions, next steps and windows that belong to a task, so you can drop it, switch, and come back without rebuilding it in your head. Recall and source are central here.

- **For:** This is what the research problem is about (resuming interrupted work). It's what makes Inset different from every task manager. Window-aware capture and recall are hard to copy for web-first tools.
- **Against:** Testers valued source and jump-back least (4 of 10). The benefit is about the second visit, which a short test barely reaches. "Context" is abstract and hard to sell in one line.
- **Verdict:** The best long-term moat, but not yet proven. It needs a longer test, not a bigger feature set.

### Option D: The context layer for AI work

Many testers are developers, and our sources already name ChatGPT, Claude, Codex and T3 threads. Inset becomes the place where you gather what you want to hand to an AI (code, errors, screenshots with pins, pages) and Copy with Details turns it into a prompt-ready Markdown pack.

- **For:** Timely and growing. A real, daily pain: building context for an AI chat is copy-paste across many windows. We already have 80% of it. Local-only is a plus, since people are careful about what they send to AI.
- **Against:** Fast-moving space where AI tools themselves add context gathering (screen sharing, IDE integration, memory). Ties our identity to someone else's product cycle. Narrower audience.
- **Verdict:** A strong use case and a good wedge for marketing to developers. Not the whole identity.

### Option E: Ambient memory that records everything

Capture continuously (like Recall or screenpipe) and let people search it.

- **For:** Interviewees were open to continuous capture. Zero effort.
- **Against:** Conflicts directly with "must not go outside" in practice, even if stored locally, because IT and users fear what's recorded. Big engineering (OCR, indexing, storage). Competes with an OS vendor. Removes the intent that makes the shelf useful: a shelf of things you chose is short; a recording of everything is a search problem.
- **Verdict:** No.

### Recommendation

**Lead with C, deliver through B, and use D as the sharpest example.** In one sentence:

> **Inset keeps the loose ends of what you're working on beside the window you're working in, until you've finished them or handed them to the place they belong.**

Three consequences answer questions 3 and 4:

- **The lifespan of a shelf item is hours to days, not months.** Inset is short-term working memory, not long-term storage.
- **An empty shelf is the goal.** A full, old shelf means Inset failed. This is the opposite of task managers and note apps, which measure success by how much you put in.
- **Every item has three ways out:** done (checked and archived), handed off (to a task app, an issue, a message, an AI chat), or let go (archived because it no longer matters). The shelf exists to make those three exits fast.

**Decided:** Inset is **short-term working memory, built to empty**, accepted as written above (C leads, delivered through B). It is also the core message of the pitch, at its opening and its close.

---

## 4. What happens to the tasks we capture? (questions 5 to 8)

### Option 1: Keep everything in Inset, build our own workflow

Projects, priorities, reminders, review.

- **For:** Full control, one place.
- **Against:** Option A again. Competes with the user's existing system and doubles their lists.

### Option 2: Export everything, keep nothing

Every task gets sent somewhere, Inset only holds the queue.

- **For:** Clean, no competition.
- **Against:** Many loose ends are too small for a task app ("ask Marco about the cap", "check this error after lunch"). Forcing them into Todoist or Jira is friction, so people won't capture them.

### Option 3: Split by size and lifespan (recommended)

- **Small and soon** stays in Inset until done: the Now list, Next Steps, today's loose ends. That's what #119 and #106 are about, and they fit.
- **Big or later** gets handed off: anything that needs a date next month, a project, other people, or recurrence. Inset doesn't grow features for those; it makes the handoff one step.
- **Nobody acted on it** gets a gentle exit (see "Let things go" below), not an ever-growing backlog.

### How handoff should work without breaking "uploads nothing"

"Inset sends your items nowhere" is a promise and a reason for IT approval. Handoff can still be good if Inset never talks to a cloud service itself:

| Way | How | Cloud contact by Inset | Effort | Recommendation |
| --- | --- | --- | --- | --- |
| Clipboard | Copy with Details / Copy as List as Markdown (exists) | None | Done | Keep, make it more visible |
| App links | Open the target's own URL scheme or desktop app with the text filled in, e.g. Things, Todoist, Obsidian, OmniFocus, Linear, a new GitHub issue page in the browser | None: the target app or browser does the sending | Small per target | **Yes, next step.** A "Send to…" menu with a few presets |
| OS share | macOS share sheet, Windows share | None | Small | Yes, as a fallback for anything else |
| Files | Write Markdown files into a folder the user picks (an Obsidian vault, a repo `notes/` folder) | None | Medium | Later, if users ask |
| Direct API sync | Inset logs into Todoist/Linear/Jira and creates tasks | **Yes** | Large, and ongoing | **No.** It breaks the privacy promise and makes us an integrations company |

After a handoff, the item should leave the shelf (archived, with "Sent to Things" as its fate), so the shelf keeps emptying.

**Decided (#157):** hand-off is **local only**. Inset never connects to a cloud service itself, so "uploads nothing" stays true. The first targets are the share sheet and the clipboard; app links come later. After sending, the item archives itself with its fate ("Sent to …"), with undo. Later this can be customised in workflows.

### Let things go

A shelf that only grows becomes the backlog people fled from. Options:

- **Do nothing:** simplest, but the shelf fills up and Inset becomes "another inbox to feel guilty about".
- **Auto-archive after N days untouched:** effective, but silent loss feels unsafe.
- **A short weekly or "stale" prompt:** items untouched for a week fade and offer Keep, Send to…, or Archive in one click. Recommended, as long as it stays one gentle line, not a review ritual.

**Decided (#161):** stale items fade after **7 days** (the number can be changed) and offer Keep, Send to… and Archive (#186). Nothing is archived silently. The empty state and the moment the shelf is cleared get their own design (#187). There is no extra "your shelf is long" hint, because the fade already does that job. The Archive keeps items forever.

### Where our own task features stop

A clear line, so the drift has a limit:

- **In:** check off, a checklist per item, a due date as a simple hint, one local notification on an item's due day (#154), the Now list, sections as loose groups.
- **Out:** projects and subprojects, priorities, recurring tasks, reminders at a time (no times, snooze or repeats), calendar views, assignees, dependencies, sync, mobile.

If an issue needs something from the "out" list, the answer is a better handoff, not the feature.

---

## 5. Who is it for, and how much customisation? (questions 9 to 11)

### First user

| Option | For | Against |
| --- | --- | --- |
| Developers who work with AI tools | Matches our testers and our source features (GitHub, code files, AI threads). Many interruptions, lots of context. Reachable on GitHub, X, Hacker News | Picky, already have many tools |
| Knowledge workers in general | Big market | Vague, nobody recognises themselves. Pushes us toward generic productivity |
| Teams with IT approval needs | Local-only is a real advantage. Can pay | Long sales cycles, admin features, not our stage |

**Recommendation:** design for **developers and technical people who switch between many windows and AI tools**, and keep the product general enough that anyone who juggles windows can use it. Enterprise and IT come later, and local-only already prepares for them.

**Decided for the pitch (#158):** the pitch talks only about the group we tested: developers with many programs open at once. Lorin's proposal to shift toward high-expectation people in software (leads, busy developers, founders, C-level) is decided after the pitch, leaning toward it. We make no claims about a group we haven't tested, and we run no extra interviews for it now.

### Customisation

| Option | For | Against |
| --- | --- | --- |
| Opinionated, almost no options | Simple, fast, easy to explain and test | Some people won't fit |
| Customisable at the edges | Fits existing workflows without making Inset complex | Requires saying no to some requests |
| Workflow builder (custom fields, statuses, rules, views) | Power users love it | Becomes Notion-lite. Settings pages grow, testers already forgot features (#110), more to test on two platforms |

**Recommendation: opinionated inside, customisable at the edges.** People can change how things get in (shortcut, default section, which captures are allowed) and where they go out (Send to… targets, copy format, storage folder). They can't redesign the shelf's inside: no custom fields or statuses. Workflow rules are decided later, when app connections and Send to… workflows are built (#157). That answers "how should people customise their workflow": **they keep their workflow, and they plug Inset into its start and end.**

---

## 6. What is our USP? (questions 12 to 15)

### Candidates

1. **"Beside the window you're in."** Capture and recall happen where the work is, without switching apps. Hard for web or mobile-first tools to copy. Raycast or the OS could copy parts of it.
2. **"Every item knows where it came from."** Source and jump-back. Distinctive, but rated useful by 4 of 10.
3. **"Uploads nothing."** Real and rare, especially compared with Recall-style tools and cloud task apps. On its own it's a property, not a reason to install.
4. **"A shelf that empties."** Built to be cleared: done, handed off or let go. A stance against backlog culture that no task manager can take without contradicting itself.
5. **"Context for your AI."** Gather snippets, screenshots and pages and copy them as one prompt-ready pack.

### Can it be copied?

Any single feature can be. The combination is harder: a window-aware, local-only, short-lived working memory that hands off to your existing tools. A task manager can't adopt "empty the shelf" without undermining itself. An OS vendor can copy window awareness but is unlikely to build handoff to competitors' apps.

### Recommended USP

> **Inset is where loose ends wait beside your work, not in another app, and it helps you clear them.**

Supported by: beside the window (how), knows where it came from (why it's useful later), uploads nothing (why it's safe), hands off to your tools (why it's not another task app).

### Source and recall (question 13)

| Option | For | Against |
| --- | --- | --- |
| Drop them | Less complexity | Throws away the most distinctive part before it was tested properly |
| Keep, but quieter | Capture stays the headline. Source works in the background. The pill stays opt-out | Moat is less visible |
| Double down (more automatic window context, #121) | Strengthens C | Risk of building more of what testers didn't value |

**Recommendation: keep it automatic and quiet, and let feedback decide.** Source costs the user nothing if it needs no extra step, which is what #121 already asks for. A short test can't show the value of coming back days later, so we invest more only when testers and users tell us it helps (section 7).

### Local-only (question 14)

**Market it, but as the second sentence, not the headline.** It's a reason to trust, and a reason IT says yes. It's not a reason to want. Keep every feature compatible with it, which section 4 shows is possible for handoff.

### AI (question 15)

**Be a good feeder, not an AI product.** Make Copy with Details produce excellent context packs (decided: we stay with Copy as Markdown and build no MCP server), name AI threads as sources, and let people send items to an AI chat the same way they send them to Things. Don't build an AI assistant into Inset now: it needs a model, which means either cloud calls (breaks the promise) or a large local model (heavy), and it moves the product's identity onto someone else's roadmap. Revisit if local models get small enough to ship.

---

## 7. How do we prove Inset helps? (questions 16 and 17)

We can't claim "saves time" without measuring it, and we collect no analytics. Options:

| Option | For | Against |
| --- | --- | --- |
| Opt-in anonymous analytics | Real usage data | Weakens "sends nothing", even opt-in. Needs a backend |
| **Local stats the user can see, and share on request** | Keeps the promise. Gives users their own feedback ("12 loose ends cleared this week") | Only testers who agree share them |
| Structured diary study with testers | Rich, honest data | Manual effort |
| Before/after resumption test | Can show time saved, the claim we want to make | Needs design and enough people |

The proposal was a two-week tester study plus local stats, with a "closed-loop rate" (share of items that leave the shelf within 7 days) as the one number to move.

**Decided: no user tracking of any kind.** No analytics, no opt-in analytics, and no local stats either, not even ones only the user sees. No two-week study and no closed-loop rate. In Inset's words: _"We don't track users. This is our promise."_

So proof comes only from what people choose to tell us:

- **Feedback through a link**, not inside the app: a Send Feedback… link in the shelf's ⋯ menu on both platforms (#185). No inline asks, popups or weekly prompts (#151).
- **Feedback codes in the changelog,** so people can see that their request shipped (#164).
- **Tester sessions** for specific changes, such as the search prototype (#189).

That answers question 17: there is no number we measure. We make no claim about productivity on the website, and #122's rules hold: no time saved, no ROI.

---

## 8. Focus: what we say no to (questions 18 and 19)

### Not doing (for now)

**Decided (#188):** projects, priorities, recurring tasks, calendar views, collaboration and sharing, accounts, cloud sync run by Inset, mobile apps, a built-in AI assistant, continuous screen recording, custom fields.

Two items from the proposal came **off** the list:

- **Timed reminders:** a light version is allowed, one local notification on an item's due day (#154). Inset still does not become a reminder app: no times, no snooze, no repeats.
- **Workflow rules:** decided later, when app connections and Send to… workflows are built (#157).

Recorded with the list:

- **Hand-off is local only:** share sheet, clipboard, later app links. No direct cloud integrations, so "uploads nothing" stays true.
- **No user tracking,** not even local stats. That is a promise.
- **Never capture without Double Shift.** No clipboard history, no automatic capture.

Each of these can come back if people show a need that handoff can't meet. Writing them down means the default answer is no.

### A filter for every new issue

**Decided:** these questions are a **guideline** for writing and judging issues. They are not added to the issue templates.

1. Does it make capturing a loose end faster or calmer, **beside the window**?
2. Does it help an item **leave** the shelf (done, handed off, let go)?
3. Does it help someone **get back into** a task (source, recall, linked windows)?
4. Does it keep "**uploads nothing**" true?
5. Would it make Inset need a **settings page, tutorial step or new concept** to explain? If yes, can it be cut down?

An issue needs a yes on at least one of 1 to 3, a yes on 4, and a good answer to 5.

### Applying it to the open issues

| Issue | Fits? | Note |
| --- | --- | --- |
| #119 Now section | Yes (2) | Fits well: small, short-lived, empties itself. Keep its "leave out" list strict |
| #106 Next Steps from checklist lines | Yes (1) | Fine, as long as Next Steps stay a checklist, not subtasks |
| #108 Done row, #109 fewer chips | Yes (2, 5) | Reduce noise; good |
| #110 Command palette | Yes (5) | Makes features findable without more UI |
| #121 Window context in Quick Capture | Yes (3) | Keep it automatic and optional, as the issue says |
| #118 Storage location | Yes (4) | Keeps the promise while allowing sync by the user |
| #120 Item name | Neutral | Decided: items are called **Asides** in the app and docs (code keeps "item") |
| #122 Website positioning | Was blocked on this | Unblocked: headline decided (section 10) |

Nothing open today crosses the line into the "not doing" list. The drift is in the direction, not yet in the code. That's the right moment to set the line.

---

## 9. Business model (question 20)

The app is free and MIT licensed today. Options, briefly, since this doesn't have to be decided now but affects the rest:

| Option | For | Against |
| --- | --- | --- |
| Stay free and open source | Trust, adoption, fits local-only | No income, depends on our time |
| One-time paid licence, free trial | Fits local apps with no server costs. Common for Mac utilities | Needs licensing, store or payment setup |
| Free core, paid "Pro" for handoff presets and power features | Keeps capture free | Risk of the paid tier pulling us into Option A features |
| Team/IT licence (managed settings, deployment, policy) | Local-only is a selling point for IT | Sales effort, admin features, later stage |
| Subscription with cloud sync | Recurring revenue | Breaks the promise. Not recommended |

**Recommendation:** stay free for now. A one-time licence or an IT licence fits the product. A subscription for sync doesn't.

**Decided (#160):** when Inset costs money, it is a **one-time licence**. When that happens is decided later.

---

## 10. Decisions in short

1. **Identity:** short-term working memory, built to empty. Inset keeps the loose ends of your current work beside the window you're in, until you finish them or hand them off. Not a task manager and not an archive. This is also the pitch's core message.
2. **Tasks:** small and soon stay in Inset (Now, Next Steps). Big or later get handed off. Stale items fade after 7 days and offer Keep, Send to… or Archive; nothing is archived silently.
3. **Handoff:** local only. Share sheet and clipboard first, app links later. Never through cloud APIs.
4. **Customisation:** change what comes in and where it goes out, not the inside. Workflow rules are decided later.
5. **User:** the pitch talks only about the group we tested, developers with many programs open. A shift in target group is decided after the pitch.
6. **USP:** loose ends wait beside your work and get cleared. Supported by source, local-only and handoff.
7. **AI:** a great feeder of context through Copy as Markdown, not an AI product.
8. **Proof:** no user tracking, not even local stats. We learn from feedback people send us through a link.
9. **Focus:** a written "not doing" list (section 8). The five-question filter is a guideline, not part of the issue templates.
10. **Business:** free for now; later a one-time licence.

### Website headline for #122

**Decided:** **"Park the thought. Keep working."** It is the headline everywhere: the website and the pitch's title slide. It claims no saved time.

The other candidates were "Loose ends, beside your work." and "Catch it beside the window you're in. Clear it when you're done."

Subhead direction: _Select anything and tap Shift twice. Inset keeps it next to your work, remembers where it came from, and hands it to your task app when it's bigger than a moment. Nothing leaves your computer._

---

## 11. Decisions for Lorin and Levin

Answered in the decision meeting on 9 December 2026.

1. Do we accept **"short-term working memory, built to empty"** as Inset's identity (Option C led, through B)? **Yes**, as written (#126).
2. Do we adopt the **"not doing" list** in section 8, and the **five-question filter** for issues? **The list yes, with changes** (due-day notification allowed, workflow rules decided later; #188). **The filter only as a guideline**, not in the issue templates.
3. Do we build **"Send to…" with app links** as the next handoff step, and rule out direct cloud integrations? **Local hand-off only, no cloud integrations.** Share sheet and clipboard first, app links later (#157).
4. Do we add a **gentle stale-item prompt**, and if so after how many days? **Yes, after 7 days**, customisable (#161, #186).
5. Do we run the **two-week tester study** with local stats before investing more in source and recall? **No.** No study and no stats: we don't track users.
6. Which **headline direction** goes into #122? **"Park the thought. Keep working."**
7. Do we pick an **item name** in #120 that fits "short-lived"? **Yes: Asides** (app and docs only).

The roadmap (#124) is ordered by these decisions.
