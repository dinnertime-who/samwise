import { useEffect, useRef, useState } from "react";
import { Tooltip } from "./tooltip";

/**
 * 앞을 줄일 때는 `rtl` 칸에 넣고 글의 양 끝에 둬 차례를 지킨다. `<bdi>`로 감싸면 WebKit이
 * 말줄임표를 자르거나 그리지 않는다.
 */
const LTR = "\u200e";

type TruncateProps = {
  text: string;
  /** 요소 경로처럼 뒤쪽이 중요하면 앞을 줄인다. */
  keep?: "start" | "end";
  className?: string;
};

/**
 * 한 줄로 줄이고, 잘렸으면 마우스를 올리거나 초점이 올 때 전체를 보여준다.
 * 초점은 가장 가까운 버튼이나 tabindex 가 있는 조상의 것을 따른다.
 */
export function Truncate({
  text,
  keep = "start",
  className = "",
}: TruncateProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const show = () => setShown(element.scrollWidth > element.clientWidth);
    const hide = () => setShown(false);
    const host = element.closest("button, a, [tabindex]");
    element.addEventListener("mouseenter", show);
    element.addEventListener("mouseleave", hide);
    host?.addEventListener("focus", show);
    host?.addEventListener("blur", hide);
    return () => {
      element.removeEventListener("mouseenter", show);
      element.removeEventListener("mouseleave", hide);
      host?.removeEventListener("focus", show);
      host?.removeEventListener("blur", hide);
    };
  }, []);

  return (
    <Tooltip text={text} open={shown}>
      <span
        ref={ref}
        dir={keep === "end" ? "rtl" : undefined}
        className={`min-w-0 truncate ${keep === "end" ? "text-left" : ""} ${className}`}
      >
        {keep === "end" ? `${LTR}${text}${LTR}` : <bdi dir="ltr">{text}</bdi>}
      </span>
    </Tooltip>
  );
}
