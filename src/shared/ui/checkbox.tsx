import { useId } from "react";
import { Icon } from "./icon";

type CheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** 주면 바꿀 수 없고 이유를 아래에 적는다. */
  disabledReason?: string;
};

export function Checkbox({
  label,
  checked,
  onChange,
  disabledReason,
}: CheckboxProps) {
  const id = useId();
  return (
    <div>
      <label className="flex min-h-7.5 items-center gap-2">
        <span className="relative grid size-3.5 shrink-0 place-items-center">
          <input
            type="checkbox"
            checked={checked}
            aria-disabled={disabledReason ? true : undefined}
            aria-describedby={disabledReason ? id : undefined}
            onChange={(event) =>
              !disabledReason && onChange(event.currentTarget.checked)
            }
            className="peer absolute inset-0 appearance-none rounded-inner border border-field bg-panel checked:border-design checked:bg-design aria-disabled:border-line aria-disabled:checked:bg-sub"
          />
          <Icon
            name="check"
            size={14}
            className="pointer-events-none relative hidden text-panel peer-checked:block"
          />
        </span>
        {label}
      </label>
      {disabledReason && (
        <p id={id} className="pl-5.5 text-label text-sub">
          {disabledReason}
        </p>
      )}
    </div>
  );
}
