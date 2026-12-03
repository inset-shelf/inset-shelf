"use client";

import { cn } from "cn";
import * as React from "react";
import { HexColorPicker } from "react-colorful";

import { Input } from "@/components/ui/input";

const HEX = /^#?[\da-f]{6}$/iu;

/** A saturation square and hue strip, with the colour as a hex field below and `fieldEnd` beside it. `onChange` gets lowercase `#rrggbb`, or null while the field holds something that isn't a colour. */
function ColorPicker({
  className,
  fieldEnd,
  invalid,
  onChange,
  value,
  ...props
}: Omit<React.ComponentProps<"div">, "onChange"> & {
  value: string;
  /** The field holds text that isn't a colour; once this is false again, the field shows `value`. */
  invalid: boolean;
  onChange: (hex: string | null) => void;
  fieldEnd?: React.ReactNode;
}) {
  const [text, setText] = React.useState(value);
  const [shown, setShown] = React.useState(value);

  // A colour set from outside (the drawing's ink after a theme change, a saved colour) replaces the field's text, even the same colour over text that isn't one.
  if (value !== shown || (!invalid && !HEX.test(text))) {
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
        {fieldEnd}
      </div>
    </div>
  );
}

export { ColorPicker };
