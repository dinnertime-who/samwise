import {
  SelectContent,
  SelectItem,
  Select as SelectRoot,
  SelectTrigger,
  SelectValue,
} from "#kit/select";
import { Icon, type IconName } from "./icon";

export type Option<V extends string> = {
  value: V;
  label: string;
  disabled?: boolean;
};

type SelectProps<V extends string> = {
  label: string;
  value: V;
  options: readonly Option<V>[];
  onChange: (value: V) => void;
  icon?: IconName;
  /** sm 은 목록 위의 필터와 정렬에 쓴다. 테두리가 없다. */
  size?: "sm" | "md";
  disabled?: boolean;
};

/** Radix의 고르기는 빈 글자를 값으로 받지 않는다. 다른 값과 겹치지 않는 글자로 바꿔 넘긴다. */
const EMPTY = "\u0000";
const encode = (value: string) => value || EMPTY;
const decode = (value: string) => (value === EMPTY ? "" : value);

export function Select<V extends string>({
  label,
  value,
  options,
  onChange,
  icon,
  size = "md",
  disabled,
}: SelectProps<V>) {
  return (
    <SelectRoot
      value={encode(value)}
      disabled={disabled}
      onValueChange={(next) => onChange(decode(next) as V)}
    >
      <SelectTrigger
        aria-label={label}
        size={size === "sm" ? "sm" : "default"}
        className={
          size === "sm"
            ? "min-w-0 border-transparent text-muted-foreground text-xs hover:bg-muted hover:text-foreground"
            : "w-full min-w-0"
        }
      >
        {icon && <Icon name={icon} size={14} />}
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        <div className="p-1">
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={encode(option.value)}
              disabled={option.disabled}
            >
              {option.label}
            </SelectItem>
          ))}
        </div>
      </SelectContent>
    </SelectRoot>
  );
}
