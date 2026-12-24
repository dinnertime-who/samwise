import type { PageResult, RunResult } from "../../../shared/inspection";
import { Icon, PanelHeader, PanelSection } from "../../../shared/ui";
import { type ScreenDifferences, screenDifferences } from "../model/screen.ts";
import type { ResultSelection } from "../model/selection.ts";
import { failureAt, unknownText } from "../model/verdict.ts";
import { Differences, ElementName, type Picking } from "./differences.tsx";
import { Expectations } from "./expectations.tsx";
import { FailureSection, type FixActions } from "./failure-section.tsx";
import { Fold } from "./fold.tsx";

function Passed({ unchecked }: { unchecked: number }) {
  return (
    <p className="flex items-center gap-2 pb-2">
      <Icon name="check" size={14} className="text-sub" />
      통과
      {unchecked > 0 && (
        <span className="text-sub">검사 안 함 {unchecked}</span>
      )}
    </p>
  );
}

type ComparisonProps = {
  page: PageResult;
  differences: ScreenDifferences;
  picking: Picking;
  onSetSelector: FixActions["onSetSelector"];
};

function Comparison({
  page,
  differences,
  picking,
  onSetSelector,
}: ComparisonProps) {
  const { unstable, shared, different, positionOnly, unchecked } = differences;
  const select = (path: string) => onSetSelector(page.pageId, path);
  const passed = page.verdict === "passed";
  const listed = different.length > 0 || shared.length > 0 || unstable;
  return (
    <PanelSection title={passed ? undefined : "설계와 다른 요소"}>
      {passed && <Passed unchecked={unchecked.length} />}
      {unstable && (
        <p className="mb-3 text-actual">
          화면이 안정되지 않았습니다. 계속 움직이는 곳을 멈추거나 비교에서 빼
          주세요.
        </p>
      )}
      {shared.map((elements) => (
        <div key={elements.map((item) => item.path).join()} className="mb-3">
          <p className="mb-1 text-actual">같은 요소를 가리킴</p>
          {elements.map((element) => (
            <ElementName
              key={element.path}
              element={element}
              picking={picking}
            />
          ))}
        </div>
      ))}
      <Differences items={different} picking={picking} onSetSelector={select} />
      <div className={listed ? "mt-3" : ""}>
        <Fold title="위치만 다름" count={positionOnly.length}>
          <Differences
            items={positionOnly}
            picking={picking}
            onSetSelector={select}
          />
        </Fold>
        <Fold title="검사 안 함" count={unchecked.length}>
          <ul className="flex flex-col gap-1.5">
            {unchecked.map((item) => (
              <li key={item.path}>
                <ElementName
                  element={item}
                  picking={picking}
                  note={item.reason}
                />
              </li>
            ))}
          </ul>
        </Fold>
      </div>
    </PanelSection>
  );
}

type ResultPanelProps = FixActions & {
  result: RunResult;
  selection: ResultSelection;
  onSelectionChange(selection: ResultSelection): void;
};

/** 고른 단계의 페이지 이름, 다른 요소, 기대 결과. `AppShell`의 `panel`에 넣는다. */
export function ResultPanel({
  result,
  selection,
  onSelectionChange,
  ...fix
}: ResultPanelProps) {
  const page = result.pages.find((item) => item.stepId === selection.stepId);
  if (!page) return null;
  const failure = failureAt(result, page.stepId);
  const picking: Picking = {
    path: selection.path,
    onPick: (path) => onSelectionChange({ ...selection, path }),
  };
  return (
    // 접은 묶음은 단계를 바꾸면 다시 접는다.
    // biome-ignore lint/a11y/noStaticElementInteractions: 안의 초점에서 Esc 를 받는다
    <div
      key={page.stepId}
      onKeyDown={(event) => {
        if (event.key === "Escape") picking.onPick(null);
      }}
    >
      <PanelHeader title={page.pageName} />
      {failure && <FailureSection result={result} failure={failure} {...fix} />}
      {page.verdict === "unknown" && (
        <PanelSection title="확인 못 함">
          <p>{unknownText(result)}</p>
        </PanelSection>
      )}
      {page.screen && (
        <Comparison
          page={page}
          differences={screenDifferences(page.screen)}
          picking={picking}
          onSetSelector={fix.onSetSelector}
        />
      )}
      {page.expectations.length > 0 && (
        <PanelSection title="기대 결과">
          <Expectations items={page.expectations} />
        </PanelSection>
      )}
    </div>
  );
}
