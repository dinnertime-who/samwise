import { useState } from "react";
import type {
  ActionFailure,
  PageResult,
  RunResult,
} from "../../../shared/inspection";
import type { Id } from "../../../shared/ui-spec";
import { failureText } from "../model/reasons.ts";
import { initialSelection, type ResultSelection } from "../model/selection.ts";
import {
  failedInto,
  failureAt,
  graphNodes,
  unknownText,
} from "../model/verdict.ts";
import { ResultGraph } from "./result-graph.tsx";
import { NO_IMAGE, ScreenPair } from "./screen-pair.tsx";
import { Shot } from "./shot.tsx";

/** 고른 단계와 요소. 다른 결과를 받으면 처음 자리로 돌아간다. */
export function useResultSelection(result: RunResult) {
  const [state, setState] = useState(() => ({
    result,
    selection: initialSelection(result),
  }));
  if (state.result !== result) {
    setState({ result, selection: initialSelection(result) });
  }
  const select = (selection: ResultSelection) =>
    setState({ result, selection });
  return [state.selection, select] as const;
}

/** 결과 전체에 걸리는 알림. 로그인 준비 실패와 취소 */
function Banner({ result }: { result: RunResult }) {
  const { failure, outcome } = result;
  if (failure?.login) {
    return (
      <p
        role="status"
        className="shrink-0 border-border border-b bg-background px-4 py-2 text-actual"
      >
        <span className="font-semibold">로그인 준비 실패.</span>{" "}
        {failureText(failure)}
      </p>
    );
  }
  if (outcome !== "canceled") return null;
  return (
    <p
      role="status"
      className="shrink-0 border-border border-b bg-background px-4 py-2"
    >
      <span className="font-semibold">취소함.</span> 끝난 페이지의 결과만
      보여줍니다. 이미 실행한 행동은 되돌리지 않습니다.
    </p>
  );
}

/** 동작이 멈춘 순간의 화면 */
function Stopped({
  failure,
  imageBase,
  scale,
}: {
  failure: ActionFailure;
  imageBase: string;
  scale: number;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pt-2 pb-4">
      <h3 className="flex h-8 shrink-0 items-center font-semibold">
        멈춘 순간의 화면
      </h3>
      <section
        aria-label="멈춘 순간의 화면"
        // 이미지를 키보드로 굴릴 수 있어야 한다.
        // biome-ignore lint/a11y/noNoninteractiveTabindex: 스크롤 영역
        tabIndex={0}
        className="flex min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-sidebar"
      >
        {failure.screenshot ? (
          <Shot
            src={`${imageBase}${failure.screenshot}`}
            alt="멈춘 순간의 화면 이미지"
            scale={scale}
            actualSize={false}
          />
        ) : (
          <p className="m-auto p-4 text-muted-foreground">{NO_IMAGE}</p>
        )}
      </section>
    </div>
  );
}

type ResultViewProps = {
  result: RunResult;
  /** 뒤에 이미지 파일 이름을 붙이면 `<img>`의 주소가 된다 */
  imageBase: string;
  /** 단계마다 지금 시나리오에서의 세로 위치 */
  positions: Readonly<Record<Id, number>>;
  selection: ResultSelection;
  onSelectionChange(selection: ResultSelection): void;
  /** 결과의 그래프 대신 놓는 것. 검수 중의 진행 그래프다 */
  graph?: React.ReactNode;
  /** 이미지 위에 적는 말. 예: '지난 결과' */
  caption?: string;
  /** 검수한 뒤에 명세가 바뀌었으면 흐리게 보인다. */
  stale?: boolean;
};

function Body({
  result,
  imageBase,
  page,
  selection,
  onSelectionChange,
}: Pick<
  ResultViewProps,
  "result" | "imageBase" | "selection" | "onSelectionChange"
> & { page: PageResult }) {
  const failure = failureAt(result, page.stepId);
  if (failure) {
    return (
      <Stopped
        failure={failure}
        imageBase={imageBase}
        scale={result.deviceScaleFactor}
      />
    );
  }
  if (!page.screen) {
    return (
      <p className="m-auto p-4 text-muted-foreground">
        확인 못 함. {unknownText(result)}
      </p>
    );
  }
  return (
    <ScreenPair
      // 다른 페이지의 이미지 크기와 스크롤을 이어받지 않는다.
      key={`${imageBase}${page.stepId}`}
      design={page.screen.design}
      actual={page.screen.actual}
      imageBase={imageBase}
      scale={result.deviceScaleFactor}
      path={selection.path}
      onShowAll={() => onSelectionChange({ ...selection, path: null })}
    />
  );
}

/** 결과 화면의 작업 영역: 위에 그래프, 아래에 설계와 실제 이미지나 멈춘 화면 */
export function ResultView(props: ResultViewProps) {
  const { result, positions, selection, onSelectionChange, stale } = props;
  const page = result.pages.find((item) => item.stepId === selection.stepId);
  return (
    <div
      className={`flex h-full min-h-0 flex-col ${stale ? "stale-images" : ""}`}
    >
      {!props.graph && <Banner result={result} />}
      {props.graph ?? (
        <div
          className={`shrink-0 border-border border-b ${stale ? "stale-result" : ""}`}
        >
          <ResultGraph
            nodes={graphNodes(result)}
            positions={positions}
            failedInto={failedInto(result)}
            selected={selection.stepId}
            onSelect={(stepId) => {
              if (stepId !== selection.stepId) {
                onSelectionChange({ stepId, path: null });
              }
            }}
          />
        </div>
      )}
      {props.caption && (
        <p className="shrink-0 px-4 pt-2 font-semibold">{props.caption}</p>
      )}
      {page && <Body {...props} page={page} />}
    </div>
  );
}
