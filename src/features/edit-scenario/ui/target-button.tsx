import { Button, Truncate } from "../../../shared/ui";
import type { ElementPath } from "../../../shared/ui-spec";

/** 고른 대상을 적은 버튼. 누르면 대상을 고르는 창을 연다. */
export function TargetButton({
  of,
  target,
  name,
  onClick,
}: {
  /** 무엇의 대상인지. 예: '1번 행동' */
  of: string;
  target: ElementPath | null;
  /** 고른 대상의 이름 */
  name: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="text"
      icon="target"
      aria-label={
        target === null ? `${of}의 대상 고르기` : `${of}의 대상: ${name}`
      }
      className="max-w-full"
      onClick={onClick}
    >
      {target === null ? "대상 고르기" : <Truncate text={name} keep="end" />}
    </Button>
  );
}
