import type { ReactElement } from "react";
import {
  TooltipContent,
  TooltipProvider,
  Tooltip as TooltipRoot,
  TooltipTrigger,
} from "#kit/tooltip";

/**
 * 마우스나 초점이 닿은 요소 아래에 글자를 띄운다. `text`가 없으면 요소만 그린다.
 * `open`을 주면 열고 닫기를 부르는 쪽이 정한다.
 */
export function Tooltip({
  text,
  open,
  children,
}: {
  text: string | undefined;
  open?: boolean;
  children: ReactElement;
}) {
  return (
    <TooltipProvider>
      <TooltipRoot open={text ? open : false}>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        {text && (
          <TooltipContent
            side="bottom"
            align="start"
            collisionPadding={8}
            // 바깥을 누르면 닫는 기본 동작은 여는 요소를 눌러도 닫는다. 마우스나 초점이
            // 떠나면 닫히므로 따로 필요하지 않다.
            onPointerDownOutside={(event) => event.preventDefault()}
            className="pointer-events-none wrap-anywhere text-left"
          >
            {text}
          </TooltipContent>
        )}
      </TooltipRoot>
    </TooltipProvider>
  );
}
