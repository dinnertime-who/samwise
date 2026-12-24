import {
  type ComponentProps,
  type FocusEvent,
  type MouseEvent,
  useId,
} from "react";
import { Icon, type IconName } from "./icon";
import { useTooltip } from "./tooltip";

type Variant = "primary" | "secondary" | "text";
/** 높이 28, 30, 32 */
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  primary:
    "bg-design font-semibold text-panel hover:bg-pick-ink aria-disabled:bg-hit aria-disabled:text-sub disabled:bg-hit disabled:text-sub",
  secondary:
    "border border-field bg-panel text-ink hover:bg-chrome aria-disabled:border-line aria-disabled:text-sub disabled:border-line disabled:text-sub",
  text: "text-design hover:underline aria-disabled:text-sub disabled:text-sub",
};

const SIZE: Record<Size, string> = {
  sm: "h-7 rounded-control px-3",
  md: "h-7.5 rounded-control px-3",
  lg: "h-8 rounded-item px-3.5",
};

type ButtonBase = ComponentProps<"button"> & {
  /** 주면 눌리지 않고, 마우스와 초점에 이유를 보여준다. 초점은 받는다. */
  disabledReason?: string;
};

type ButtonProps = ButtonBase & {
  variant?: Variant;
  size?: Size;
  icon?: IconName;
};

function useDisabledReason({
  disabledReason,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
}: ButtonBase) {
  const id = useId();
  const { show, hide, tooltip } = useTooltip(disabledReason);
  return {
    props: {
      "aria-disabled": disabledReason ? true : undefined,
      "aria-describedby": disabledReason ? id : undefined,
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        if (disabledReason) event.preventDefault();
        else onClick?.(event);
      },
      onMouseEnter: (event: MouseEvent<HTMLButtonElement>) => {
        show(event.currentTarget);
        onMouseEnter?.(event);
      },
      onMouseLeave: (event: MouseEvent<HTMLButtonElement>) => {
        hide();
        onMouseLeave?.(event);
      },
      onFocus: (event: FocusEvent<HTMLButtonElement>) => {
        show(event.currentTarget);
        onFocus?.(event);
      },
      onBlur: (event: FocusEvent<HTMLButtonElement>) => {
        hide();
        onBlur?.(event);
      },
    },
    extra: disabledReason && (
      <>
        <span id={id} hidden>
          {disabledReason}
        </span>
        {tooltip}
      </>
    ),
  };
}

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  disabledReason,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const { props, extra } = useDisabledReason({ disabledReason, ...rest });
  const box = variant === "text" ? "rounded-control" : SIZE[size];
  return (
    <>
      <button
        type="button"
        {...rest}
        {...props}
        className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap ${box} ${VARIANT[variant]} ${className}`}
      >
        {icon && <Icon name={icon} size={14} />}
        {children}
      </button>
      {extra}
    </>
  );
}

type IconButtonProps = Omit<ButtonBase, "children" | "aria-label"> & {
  icon: IconName;
  /** 화면 읽기 프로그램이 읽는 이름 */
  label: string;
};

export function IconButton({
  icon,
  label,
  disabledReason,
  className = "",
  ...rest
}: IconButtonProps) {
  const { props, extra } = useDisabledReason({ disabledReason, ...rest });
  return (
    <>
      <button
        type="button"
        {...rest}
        {...props}
        aria-label={label}
        className={`grid size-7 shrink-0 place-items-center rounded-control text-sub hover:bg-chrome hover:text-ink aria-disabled:opacity-40 disabled:opacity-40 ${className}`}
      >
        <Icon name={icon} />
      </button>
      {extra}
    </>
  );
}
