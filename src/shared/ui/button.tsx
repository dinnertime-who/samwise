import { type ComponentProps, type ReactElement, useId } from "react";
import { Button as KitButton } from "#kit/button";
import { Icon, type IconName } from "./icon";
import { Tooltip } from "./tooltip";

type KitProps = ComponentProps<typeof KitButton>;

/** field는 고른 값을 보이는 입력칸 모양이다. */
type Variant = "primary" | "secondary" | "ghost" | "text" | "field";

const LOOK: Record<Variant, Pick<KitProps, "variant" | "className">> = {
  primary: { variant: "default" },
  secondary: { variant: "outline" },
  ghost: { variant: "ghost" },
  text: { variant: "link", className: "h-auto border-0 px-0 has-[>svg]:px-0" },
  field: {
    variant: "outline",
    className: "w-full min-w-0 justify-start border-input font-normal",
  },
};

/** 눌리지 않는 버튼도 초점을 받아 이유를 알린다. 그래서 `disabled`를 쓰지 않는다. */
const BLOCKED =
  "aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:active:translate-y-0";

type ButtonBase = Omit<KitProps, "variant" | "size" | "asChild"> & {
  /** 주면 눌리지 않고, 마우스와 초점에 이유를 보여준다. 초점은 받는다. */
  disabledReason?: string;
};

type ButtonProps = ButtonBase & {
  variant?: Variant;
  /** 높이 28, 32 */
  size?: "sm" | "md";
  icon?: IconName;
};

/** 막힌 이유를 툴팁과 화면 읽기 프로그램에 알린다. */
function Blockable({
  disabledReason,
  onClick,
  onPointerDown,
  className = "",
  ...rest
}: KitProps & { disabledReason?: string }) {
  const id = useId();
  if (!disabledReason) {
    return (
      <KitButton
        type="button"
        onClick={onClick}
        onPointerDown={onPointerDown}
        className={className}
        {...rest}
      />
    );
  }
  const button: ReactElement = (
    <KitButton
      type="button"
      {...rest}
      aria-disabled
      aria-describedby={id}
      // 누르면 툴팁이 닫히는 기본 동작을 막아, 눌러 본 사람도 이유를 읽게 한다.
      onClick={(event) => event.preventDefault()}
      onPointerDown={(event) => event.preventDefault()}
      className={`${BLOCKED} ${className}`}
    />
  );
  return (
    <>
      <Tooltip text={disabledReason}>{button}</Tooltip>
      <span id={id} hidden>
        {disabledReason}
      </span>
    </>
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const look = LOOK[variant];
  return (
    <Blockable
      {...rest}
      variant={look.variant}
      size={size === "sm" ? "sm" : "default"}
      className={`${look.className ?? ""} ${className}`}
    >
      {icon && <Icon name={icon} size={14} />}
      {children}
    </Blockable>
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
  className = "",
  ...rest
}: IconButtonProps) {
  return (
    <Blockable
      {...rest}
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      className={`text-muted-foreground ${className}`}
    >
      <Icon name={icon} />
    </Blockable>
  );
}
