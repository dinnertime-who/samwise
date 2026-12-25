import { editDocument, endCoalescing } from "../../../entities/workspace";
import type { SpecEditor } from "../../../features/edit-spec";
import {
  Button,
  Field,
  LiveTextField,
  PanelSection,
  Segmented,
} from "../../../shared/ui";
import {
  allowedMarks,
  type ElementPath,
  type PageDocument,
} from "../../../shared/ui-spec";
import {
  checkedText,
  choicesFor,
  describeSetting,
  lookupText,
  removeElementSetting,
  setElementSetting,
  skippedBy,
  staleUnder,
} from "../model/settings";

const SKIPPED = {
  excluded: "비교 제외의 안쪽이라 검사하지 않음",
  dynamicList: "변하는 목록의 안쪽이라 검사하지 않음",
};

/** 없어진 요소에 남은 설정과 지우기 */
export function StaleSettings({
  page,
  paths,
}: {
  page: PageDocument;
  paths: ElementPath[];
}) {
  if (paths.length === 0) return null;
  return (
    <PanelSection title="남은 설정">
      <p className="mb-2 text-muted-foreground">
        없어진 요소에 요소별 설정이 남아 있습니다. 검사에는 쓰지 않습니다.
      </p>
      {paths.map((path) => (
        <div key={path} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 break-all">
            {path}: {describeSetting(page.elementSettings[path] ?? {})}
          </span>
          <Button
            variant="text"
            onClick={() => editDocument(removeElementSetting(page, path))}
          >
            지우기
          </Button>
        </div>
      ))}
    </PanelSection>
  );
}

/** 선택한 요소의 검수 설정과 선택자 */
export function InspectionSection({
  editor,
  page,
}: {
  editor: SpecEditor;
  page: PageDocument;
}) {
  const path = editor.selected;
  const type = path ? editor.expansion.spec.elements[path]?.type : undefined;
  if (!(path && type)) return null;
  // 도형과 아이콘은 비교하지 않는다.
  if (allowedMarks(type).length === 0) return null;
  const setting = page.elementSettings[path];
  const skipped = skippedBy(page, editor.expansion, path);
  const choices = choicesFor(type);
  // 종류가 바뀌어 고를 수 없게 된 설정은 '그대로 비교'로 보인다.
  const chosen =
    choices.find((choice) => choice.value === setting?.mark)?.value ?? "none";

  return (
    <>
      <PanelSection title="검수">
        <Segmented
          label="검수 설정"
          value={chosen}
          options={choices.map((choice) => ({
            ...choice,
            disabledReason: skipped ? SKIPPED[skipped] : undefined,
          }))}
          onChange={(value) =>
            editDocument(
              setElementSetting(page, path, {
                mark: value === "none" ? null : value,
              }),
            )
          }
        />
        <p data-checked className="mt-1.5 mb-3 text-muted-foreground">
          {skipped ? SKIPPED[skipped] : checkedText(type, chosen)}
        </p>
        <Field label="선택자">
          <LiveTextField
            label="선택자"
            value={setting?.selector ?? ""}
            placeholder="자동으로 찾기"
            onType={(selector) =>
              editDocument(setElementSetting(page, path, { selector }), {
                coalesceKey: `selector:${path}`,
              })
            }
            onDone={endCoalescing}
          />
        </Field>
        <p className="text-muted-foreground">
          {lookupText(type, setting?.mark)}
        </p>
      </PanelSection>
      <StaleSettings page={page} paths={staleUnder(editor.expansion, path)} />
    </>
  );
}
