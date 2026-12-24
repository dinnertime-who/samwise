import { Button, PanelSection } from "../../../../shared/ui";
import type { OverrideField, StaleValue } from "../../../../shared/ui-spec";
import type { SpecEditor } from "../use-spec-editor.ts";
import { CONTENT_LABEL } from "./content-field.tsx";

type Stale = Extract<StaleValue, { type: "override" }>;

function names(fields: OverrideField[]): string {
  return fields.map((field) => CONTENT_LABEL[field]).join(", ");
}

/** 원본에서 없어진 안쪽 요소에 남은 값 */
export function StaleSection({ editor }: { editor: SpecEditor }) {
  const { target, expansion } = editor;
  if (!target || target.type === "inner") return null;
  const element = editor.document.spec.elements[target.key];
  if (element?.type !== "Component") return null;
  const stale = expansion.stale.filter(
    (item): item is Stale => item.type === "override",
  );
  const mine = Object.keys(element.props.overrides).filter((relative) =>
    stale.some(({ path }) => path === `${target.key}/${relative}`),
  );
  const theirs = stale.filter(
    (item) =>
      item.placement === target.path &&
      !mine.some((relative) => item.path === `${target.key}/${relative}`),
  );
  if (mine.length + theirs.length === 0) return null;
  return (
    <PanelSection title="남은 값">
      <p className="mb-2 text-muted-foreground">
        원본에서 없어진 요소에 바꾼 값이 남아 있습니다. 그리기에는 쓰지
        않습니다.
      </p>
      {mine.map((relative) => (
        <div key={relative} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 break-all">
            {relative}:{" "}
            {names(
              Object.keys(
                element.props.overrides[relative] ?? {},
              ) as OverrideField[],
            )}
          </span>
          <Button variant="text" onClick={() => editor.removeStale(relative)}>
            지우기
          </Button>
        </div>
      ))}
      {theirs.map((item) => (
        <p key={item.path} className="break-all">
          {item.path}: {names(item.fields)} (원본 컴포넌트 안에 있어 원본에서
          지웁니다)
        </p>
      ))}
    </PanelSection>
  );
}
