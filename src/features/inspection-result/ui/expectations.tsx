import type { DisplayExpectation } from "../../../shared/inspection";
import { Icon } from "../../../shared/ui";
import { expectationText } from "../model/reasons.ts";

/** 기대 결과 목록. `met`이 없으면 맞은 것이다. */
export function Expectations({
  items,
}: {
  items: (DisplayExpectation & { met?: boolean })[];
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item, index) => {
        const met = item.met !== false;
        return (
          // 같은 기대 결과를 두 번 적을 수 있어 자리로 구분한다.
          // biome-ignore lint/suspicious/noArrayIndexKey: 순서가 바뀌지 않는다
          <li key={index} className="flex items-start gap-2">
            <Icon
              name={met ? "check" : "close"}
              size={14}
              className={`mt-0.5 ${met ? "text-sub" : "text-actual"}`}
            />
            <span className={`min-w-0 break-words ${met ? "" : "text-actual"}`}>
              {expectationText(item)}
              <span className="sr-only">{met ? " (맞음)" : " (틀림)"}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
