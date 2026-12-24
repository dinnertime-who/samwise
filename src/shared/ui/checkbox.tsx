import { useId } from "react";
import { Checkbox as KitCheckbox } from "#kit/checkbox";
import { Label } from "#kit/label";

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
  const reasonId = useId();
  return (
    <div>
      <Label htmlFor={id} className="min-h-8 font-normal">
        <KitCheckbox
          id={id}
          checked={checked}
          aria-disabled={disabledReason ? true : undefined}
          aria-describedby={disabledReason ? reasonId : undefined}
          onCheckedChange={(next) => !disabledReason && onChange(next === true)}
          className="border-mark aria-disabled:opacity-50"
        />
        {label}
      </Label>
      {disabledReason && (
        <p id={reasonId} className="pl-6 text-muted-foreground text-xs">
          {disabledReason}
        </p>
      )}
    </div>
  );
}
