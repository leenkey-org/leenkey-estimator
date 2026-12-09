import { useId, type ComponentProps } from "react";
import { Field, fieldControlClassName, fieldDescribedBy, type FieldTextProps } from "./field";
import { Input as UiInput } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type InputProps = Omit<ComponentProps<"input">, "size"> &
  FieldTextProps & {
    /** 44 px instead of 48 px, for the desktop filter bar. */
    compact?: boolean;
    containerClassName?: string;
  };

/** Text field with its label, help and error (docs/DESIGN.md 10.1). */
export function Input({
  id,
  label,
  hideLabel,
  optional,
  help,
  error,
  compact = false,
  className,
  containerClassName,
  "aria-describedby": describedBy,
  ...props
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field
      id={inputId}
      label={label}
      hideLabel={hideLabel}
      optional={optional}
      help={help}
      error={error}
      className={containerClassName}
    >
      <UiInput
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescribedBy(inputId, { help, error }, describedBy)}
        className={cn(
          fieldControlClassName,
          compact && "h-11",
          // A file field (sale file, financing, identity): the browser's
          // button as a pill of the charte, its text centred in the field
          // instead of the raw native look (audit UX, 2026-12).
          props.type === "file" &&
            "h-auto min-h-12 cursor-pointer py-1.5 text-lk-secondary text-lk-ink-2 file:mr-3 file:h-8 file:cursor-pointer file:rounded-full file:bg-lk-stone-2 file:px-3.5 file:text-lk-secondary file:font-semibold file:text-lk-ink",
          className,
        )}
        {...props}
      />
    </Field>
  );
}
