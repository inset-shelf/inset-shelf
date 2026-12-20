import type { Metadata } from "next";

import { ChangelogList } from "@/components/changelog-list";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getPlatformChangelogs } from "@/lib/changelog";

export const metadata: Metadata = {
  title: "Changelog · Inset Shelf",
  description:
    "Every release of Inset Shelf, newest first: new features, improvements, fixes and security updates.",
};

const ChangelogPage = () => {
  const changelogs = getPlatformChangelogs();

  return (
    <>
      <SiteHeader />
      <main id="main" className="rails gutter pt-36 pb-12 md:pt-44">
        <div className="mx-auto max-w-[780px]">
          <h1 className="text-title text-neutral-950">Changelog</h1>
          <p className="text-lead text-muted-foreground mt-4 max-w-[54ch]">
            Every release of Inset Shelf, newest first. The same release notes
            ship inside the app.
          </p>
          <ChangelogList changelogs={changelogs} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
};

export default ChangelogPage;
