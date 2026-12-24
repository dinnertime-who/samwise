import { useState } from "react";
import { useRovingFocus } from "../lib/use-roving-focus";
import { useTooltip } from "./tooltip";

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

/** 화살표로 옮기면 바로 고른다. */
export function Segmented<V extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedProps<V>) {
  const choose = (key: string) => {
    const option = options.find((item) => item.value === key);
    if (option && !option.disabledReason && option.value !== value) {
      onChange(option.value);
    }
  };
  const { containerProps, itemProps } = useRovingFocus({
    keys: options.map((option) => option.value),
    preferred: value,
    axis: "both",
    onMove: choose,
  });
  const { show, hide, tooltip } = useTooltipFor(options);

  return (
    <div
      {...containerProps}
      role="radiogroup"
      aria-label={label}
      className="flex h-7.5 w-full min-w-0 rounded-control border border-field bg-panel p-0.5"
    >
      {options.map((option) => {
        const props = itemProps(option.value);
        return (
          // biome-ignore lint/a11y/useSemanticElements: 화살표 이동과 모양을 직접 다룬다
          <button
            {...props}
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            aria-disabled={option.disabledReason ? true : undefined}
            aria-description={option.disabledReason}
            onClick={() => choose(option.value)}
            onFocus={(event) => {
              props.onFocus();
              show(event.currentTarget, option.value);
            }}
            onBlur={hide}
            onMouseEnter={(event) => show(event.currentTarget, option.value)}
            onMouseLeave={hide}
            className="flex-1 whitespace-nowrap rounded-inner px-2 aria-checked:bg-hit aria-checked:font-semibold aria-disabled:text-sub"
          >
            {option.label}
          </button>
        );
      })}
      {tooltip}
    </div>
  );
}

function useTooltipFor<V extends string>(options: readonly Segment<V>[]) {
  const [value, setValue] = useState<V | null>(null);
  const reason = options.find((item) => item.value === value)?.disabledReason;
  const { show, hide, tooltip } = useTooltip(reason);
  return {
    show: (anchor: Element, next: V) => {
      setValue(next);
      show(anchor);
    },
    hide,
    tooltip,
  };
}
