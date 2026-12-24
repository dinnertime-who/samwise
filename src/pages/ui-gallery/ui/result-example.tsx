/*
 * 검수 결과 화면의 예. 앱에서 실제로 검수해 읽은 결과를 그린다.
 *
 * `sessionStorage`의 `samwise.result`에 `{ result, imageBase, positions }`를 JSON으로 담고
 * `?ui=result`를 연다. `result`와 `imageBase`는 `readInspectionResult`가 돌려준 것이다.
 */
import { useState } from "react";
import {
  ResultPanel,
  ResultView,
  useResultSelection,
  verdictSummary,
} from "../../../features/inspection-result";
import type { RunResult } from "../../../shared/inspection";
import { IconButton, Segmented } from "../../../shared/ui";
import { AppShell } from "../../../widgets/app-shell";
import { TitleMenus } from "./title-menus";

interface Stored {
  result: RunResult;
  imageBase: string;
  positions: Record<string, number>;
}

const MODES = [
  { value: "edit", label: "편집" },
  { value: "play", label: "재생" },
  { value: "result", label: "결과" },
] as const;

function Example({ result, imageBase, positions }: Stored) {
  const [selection, select] = useResultSelection(result);
  const [asked, setAsked] = useState("");
  const verdict = verdictSummary(result);
  return (
    <AppShell
      titleCenter={<TitleMenus />}
      section="pages"
      header={
        <div className="grid w-full grid-cols-[1fr_240px_1fr] items-center">
          <div className="flex min-w-0 items-center gap-2.5">
            <IconButton icon="back" label="페이지로 돌아가기" />
            <p className="truncate">
              <span className="font-semibold text-base">{verdict.label}</span>{" "}
              <span className="text-muted-foreground">{verdict.note}</span>
            </p>
          </div>
          <Segmented
            label="화면 전환"
            value="result"
            options={MODES}
            onChange={() => {}}
          />
          <p
            data-asked
            className="truncate text-right text-xs text-muted-foreground"
          >
            {asked}
          </p>
        </div>
      }
      panel={
        <ResultPanel
          result={result}
          selection={selection}
          onSelectionChange={select}
          onSetSelector={(pageId, path) =>
            setAsked(`선택자 지정: ${pageId} / ${path}`)
          }
          onFixExpectations={(stepId) =>
            setAsked(`기대 결과 고치기: ${stepId}`)
          }
        />
      }
    >
      <ResultView
        result={result}
        imageBase={imageBase}
        positions={positions}
        selection={selection}
        onSelectionChange={select}
      />
    </AppShell>
  );
}

export function ResultExample() {
  const stored = sessionStorage.getItem("samwise.result");
  if (!stored) return <p className="p-4">저장해 둔 검수 결과가 없습니다.</p>;
  return <Example {...(JSON.parse(stored) as Stored)} />;
}
