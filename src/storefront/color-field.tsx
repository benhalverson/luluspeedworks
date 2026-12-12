import { type ReactNode, useId } from "react";

export function ColorField({
  value,
  disabled,
  status,
  onChange,
  children,
}: {
  value: string;
  disabled: boolean;
  status: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="my-3 grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <label className="shrink-0 font-semibold" htmlFor={id}>
          Available colors
        </label>
        <span
          role="status"
          className="text-right text-xs text-muted-foreground"
        >
          {status}
        </span>
      </div>
      <select
        id={id}
        className="h-11 w-full min-w-0 rounded border border-input bg-card px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        <option value="">Choose a color</option>
        {children}
      </select>
    </div>
  );
}
