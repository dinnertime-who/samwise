import { useEffect, useState } from "react";
import {
  type DeletionPreview,
  deletionPreview,
  type SpecRef,
} from "../../../shared/api";
import { deletionLines } from "../lib/deletion-text.ts";
import { errorLine } from "../lib/error-text.ts";
import { refKey } from "../lib/ref-key.ts";

export type Preview =
  | { state: "loading" }
  | { state: "ready"; preview: DeletionPreview }
  | { state: "failed"; reason: string };

/** `ref`가 null이면 묻지 않는다. */
export function useDeletionPreview(ref: SpecRef | null): Preview {
  const [found, setFound] = useState<{ key: string; preview: Preview }>();
  const key = ref ? refKey(ref) : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 같은 파일이면 다시 묻지 않는다
  useEffect(() => {
    if (!ref || key === null) return;
    let alive = true;
    const put = (preview: Preview) => alive && setFound({ key, preview });
    deletionPreview(ref).then(
      (preview) => put({ state: "ready", preview }),
      (error) => put({ state: "failed", reason: errorLine(error) }),
    );
    return () => {
      alive = false;
    };
  }, [key]);
  return found && found.key === key ? found.preview : { state: "loading" };
}

/** 지울 수 있게 될 때까지의 이유. 다 확인했으면 undefined. */
export function waitingReason(preview: Preview): string | undefined {
  if (preview.state === "ready") return undefined;
  return preview.state === "loading"
    ? "함께 지울 것을 확인하는 중입니다"
    : "함께 지울 것을 확인하지 못했습니다";
}

/** 함께 지울 것. 확인하기 전부터 자리를 잡아 창의 높이가 덜 바뀌게 한다. */
export function DeletionNote({ preview }: { preview: Preview }) {
  return (
    <div aria-live="polite" className="mt-2 min-h-20 break-keep">
      {preview.state === "loading" && (
        <p className="text-muted-foreground">
          이 기기에서 함께 지울 것을 확인하는 중입니다.
        </p>
      )}
      {preview.state === "failed" && (
        <p className="text-actual">
          함께 지울 것을 확인하지 못했습니다. {preview.reason}
        </p>
      )}
      {preview.state === "ready" &&
        deletionLines(preview.preview).map((line) => <p key={line}>{line}</p>)}
    </div>
  );
}
