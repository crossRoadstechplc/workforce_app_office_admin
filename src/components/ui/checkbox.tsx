"use client";

import { useEffect, useRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

/** Native checkbox with an `indeterminate` state (for "some rows selected" headers). */
export function Checkbox({
  indeterminate = false,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { indeterminate?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !props.checked;
  }, [indeterminate, props.checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className={cn("size-4 cursor-pointer rounded border-slate-300 accent-blue-600 disabled:cursor-not-allowed", className)}
      {...props}
    />
  );
}
