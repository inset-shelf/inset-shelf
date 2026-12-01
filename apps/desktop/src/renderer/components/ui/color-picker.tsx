"use client";

import { cn } from "cn";
import * as React from "react";
import { HexColorPicker } from "react-colorful";

import { Input } from "@/components/ui/input";

const HEX = /^#?[\da-f]{6}$/iu;

/** A saturation square and hue strip, with the colour as a hex field below. `onChange` gets lowercase `#rrggbb`, or null while the field holds something that isn't a colour. */
function ColorPicker({
  className,
  onChange,
  value,
  ...props
}: Omit<React.ComponentProps<"div">, "onChange"> & {
  value: string;
  onChange: (hex: string | null) => void;
}) {
  const [text, setText] = React.useState(value);
  const [shown, setShown] = React.useState(value);

  // A colour set from outside (the drawing's ink after a theme change) replaces the field's text.
  if (value !== shown) {
    setShown(value);
    setText(value);
  }

  return (
    <div
      data-slot="color-picker"
      className={cn("flex min-h-0 flex-col gap-2.5", className)}
      {...props}
    >
      <HexColorPicker
        color={value}
        onChange={(hex) => {
          setText(hex);
          onChange(hex);
        }}
      />
      <div className="flex shrink-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="ring-foreground/10 size-8 shrink-0 rounded-md bg-(--color) ring-1 ring-inset"
          style={{ "--color": value }}
        />
        <Input
          aria-invalid={!HEX.test(text)}
          aria-label="Hex colour"
          className="font-mono"
          maxLength={7}
          onChange={(event) => {
            const next = event.target.value.trim();

            setText(next);
            onChange(
              HEX.test(next) ? `#${next.replace("#", "").toLowerCase()}` : null
            );
          }}
          spellCheck={false}
          value={text}
        />
      </div>
    </div>
  );
}

export { ColorPicker };
