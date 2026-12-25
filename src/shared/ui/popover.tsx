import type { ReactElement, ReactNode } from "react";
import {
  Popover as KitPopover,
  PopoverContent,
  PopoverTrigger,
} from "#kit/popover";

/** 버튼 옆에 띄우는 판. 바깥을 누르거나 Esc로 닫는다. */
export function Popover({
  label,
  open,
  onOpenChange,
  trigger,
  children,
}: {
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  children: ReactNode;
}) {
  return (
    <KitPopover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        aria-label={label}
        collisionPadding={8}
        // 판은 body 아래에 그려지지만 React의 이벤트는 여는 곳까지 올라간다.
        onPointerDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {children}
      </PopoverContent>
    </KitPopover>
  );
}
