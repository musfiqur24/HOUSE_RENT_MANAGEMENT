"use client";

import type { SelectHTMLAttributes } from "react";
import { Select } from "./primitives";

/** Select for GET filter forms: submits the enclosing form as soon as the value changes. */
export function AutoSubmitSelect({ onChange, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Select
      {...props}
      onChange={(event) => {
        onChange?.(event);
        event.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
