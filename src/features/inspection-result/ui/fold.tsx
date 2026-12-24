import type { ReactNode } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "#kit/collapsible";
import { Button, Icon } from "../../../shared/ui";

/** 접어 두는 묶음. '위치만 다름 12' */
export function Fold({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <Collapsible className="border-border border-t py-0.5">
      <CollapsibleTrigger asChild>
        <Button
          variant="ghost"
          className="group -ml-2 w-[calc(100%+16px)] justify-start gap-2 px-2 font-normal aria-expanded:bg-transparent"
        >
          <Icon
            name="chevron-right"
            size={14}
            className="group-aria-expanded:rotate-90"
          />
          {title} {count}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-1 pb-2">{children}</CollapsibleContent>
    </Collapsible>
  );
}
