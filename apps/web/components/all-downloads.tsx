import { DOWNLOAD_VARIANTS } from "@/lib/site";

// Every build, so people who'd rather not install can take a zip. The portable
// Windows zip runs from any folder; the Mac zip holds the same app as the disk image.
export const AllDownloads = () => (
  <div id="all-downloads" className="mt-12 w-full max-w-[30rem] scroll-mt-24">
    <h3 className="text-sm font-medium">All downloads</h3>
    <ul className="mt-4 grid gap-px overflow-hidden rounded-xl bg-black/8 ring-1 ring-black/8">
      {DOWNLOAD_VARIANTS.map(({ platform, files }) => (
        <li
          key={platform}
          className="flex items-center justify-between gap-3 bg-white/70 px-4 py-3 text-left backdrop-blur-sm"
        >
          <span className="text-sm font-medium whitespace-nowrap">
            {platform}
          </span>
          <span className="flex flex-wrap justify-end gap-1.5">
            {files.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                className="text-foreground/80 hover:text-foreground inline-flex h-7 items-center rounded-md bg-white px-2.5 text-[13px] whitespace-nowrap ring-1 ring-black/8 transition-colors hover:bg-white/60"
              >
                {label}
              </a>
            ))}
          </span>
        </li>
      ))}
    </ul>
    <p className="text-foreground/60 mt-3 text-[13px] leading-5">
      The portable Windows zip runs without installing and doesn’t update
      itself. To check a file, see{" "}
      <a
        href="/docs/install#check-a-download"
        className="decoration-foreground/25 hover:decoration-foreground/60 underline underline-offset-[3px]"
      >
        Check a download
      </a>
      .
    </p>
  </div>
);
