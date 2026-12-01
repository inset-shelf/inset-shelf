"use client";

import { cn } from "cn";
import * as React from "react";
import { HexColorPicker } from "react-colorful";

import { Input } from "@/components/ui/input";

const HEX = /^#?[\da-f]{6}$/iu;

/** A saturation square and hue strip, with the colour as a hex field below. `onChange` gets lowercase `#rrggbb`. */
function ColorPicker({
  className,
  onChange,
  value,
  ...props
}: Omit<React.ComponentProps<"div">, "onChange"> & {
  value: string;
  onChange: (hex: string) => void;
}) {
  const [text, setText] = React.useState(value);

  return (
    <div
      data-slot="color-picker"
      className={cn("flex flex-col gap-2.5", className)}
      {...props}
    >
      <HexColorPicker
        color={value}
        onChange={(hex) => {
          setText(hex);
          onChange(hex);
        }}
      />
      <div className="flex items-center gap-2">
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

            if (HEX.test(next)) {
              onChange(`#${next.replace("#", "").toLowerCase()}`);
            }
          }}
          spellCheck={false}
          value={text}
        />
      </div>
    </div>
  );
}

export { ColorPicker };
