import { useRef } from "react";
import { ToggleGroup, ToggleGroupItem } from "#kit/toggle-group";
import { Tooltip } from "./tooltip";

export type Segment<V extends string> = {
  value: V;
  label: string;
  disabledReason?: string;
};

type SegmentedProps<V extends string> = {
  label: string;
  value: V;
  options: readonly Segment<V>[];
  onChange: (value: V) => void;
};

/** 하나는 늘 골라져 있다. 화살표로 옮기면 바로 고른다. */
export function Segmented<V extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedProps<V>) {
  // 화살표가 옮긴 초점만 고르기로 본다. Tab으로 들어온 초점은 고르지 않는다.
  const byArrow = useRef(false);
  const choose = (next: string) => {
    const option = options.find((item) => item.value === next);
    if (option && !option.disabledReason && option.value !== value) {
      onChange(option.value);
    }
  };
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={choose}
      spacing={0}
      onKeyDownCapture={(event) => {
        byArrow.current = event.key.startsWith("Arrow");
      }}
      onKeyUp={() => {
        byArrow.current = false;
      }}
      className="h-8 w-full min-w-0 rounded-lg bg-muted p-[3px]"
    >
      {options.map((option) => (
        <Tooltip key={option.value} text={option.disabledReason}>
          <ToggleGroupItem
            value={option.value}
            aria-disabled={option.disabledReason ? true : undefined}
            aria-description={option.disabledReason}
            onFocus={() => byArrow.current && choose(option.value)}
            className="h-full min-w-0 flex-1 rounded-md! font-normal text-muted-foreground hover:bg-transparent aria-checked:bg-background aria-checked:font-medium aria-checked:text-foreground aria-checked:shadow-sm aria-disabled:opacity-50"
          >
            {option.label}
          </ToggleGroupItem>
        </Tooltip>
      ))}
    </ToggleGroup>
  );
}
