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
  /** sm 은 목록 위의 필터와 정렬에 쓴다. 높이 28 */
  size?: "sm" | "md";
  disabled?: boolean;
};

export function Select<V extends string>({
  label,
  value,
  options,
  onChange,
  icon,
  size = "md",
  disabled,
}: SelectProps<V>) {
  const box = size === "sm" ? "h-7 text-label" : "h-7.5";
  return (
    <span className="relative flex w-full min-w-0 items-center">
      {icon && (
        <Icon
          name={icon}
          size={14}
          className="pointer-events-none absolute left-1.75"
        />
      )}
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.value as V)}
        className={`w-full min-w-0 appearance-none truncate rounded-control border border-field bg-panel pr-5 text-ink disabled:border-line disabled:text-sub ${box} ${icon ? "pl-6" : "pl-2.25"}`}
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
      <Icon
        name="chevron-down"
        size={14}
        className="pointer-events-none absolute right-1.25 text-sub"
      />
    </span>
  );
}
