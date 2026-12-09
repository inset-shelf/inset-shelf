import { Cancel01Icon, File01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type { ComposerFile } from "@shared/contracts";

import { IconTip } from "@/shared/detail-buttons";

/**
 * Files picked with Attach Files, waiting beside the note until it is saved: each on its own line,
 * as a detail shows, its icon, its name, then ✕ to leave it out.
 */
export const WaitingFiles = ({
  files,
  onRemove,
}: {
  readonly files: readonly ComposerFile[];
  readonly onRemove: (id: string) => void;
}) =>
  files.length === 0 ? null : (
    <ul
      aria-label={
        files.length === 1
          ? "1 file to attach to the note"
          : `${files.length} files to attach to the note`
      }
      className="flex flex-col gap-1"
    >
      {files.map((file) => (
        <li className="flex min-w-0 items-center gap-1.5" key={file.id}>
          <span className="text-muted-foreground flex h-8 shrink-0 items-center">
            <HugeiconsIcon aria-hidden="true" icon={File01Icon} size={14} />
          </span>
          <span className="border-input flex h-8 min-w-0 flex-1 items-center rounded-lg border px-2 text-sm">
            <span className="truncate" title={file.name}>
              {file.name}
            </span>
          </span>
          <IconTip label={`Remove ${file.name}`}>
            <Button
              aria-label={`Remove ${file.name}`}
              className="h-8 shrink-0"
              onClick={() => {
                onRemove(file.id);
              }}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <HugeiconsIcon icon={Cancel01Icon} />
            </Button>
          </IconTip>
        </li>
      ))}
    </ul>
  );
