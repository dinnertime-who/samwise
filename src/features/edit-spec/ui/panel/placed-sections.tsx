import { useWorkspace } from "../../../../entities/workspace";
import { PanelSection, Tag } from "../../../../shared/ui";
import { isTextual, type LibraryComponent } from "../../../../shared/ui-spec";
import type { Target } from "../../model/types.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { OriginValues } from "./origin-values.tsx";
import { OverrideRows, SizeOverride, useOriginal } from "./override-fields.tsx";
import { PositionSection } from "./position-section.tsx";

function OwnerSection({ component }: { component: LibraryComponent }) {
  const project = useWorkspace(({ view }) =>
    view.phase === "open"
      ? view.session.projects.find(({ id }) => id === component.owner)?.name
      : undefined,
  );
  const shared = component.owner === null;
  return (
    <PanelSection title="소속">
      <p className="flex items-center gap-3 text-muted-foreground">
        <Tag>{shared ? "워크스페이스" : "프로젝트"}</Tag>
        {shared
          ? "모든 프로젝트가 함께 씀"
          : `${project ?? "이 프로젝트"}만 씀`}
      </p>
    </PanelSection>
  );
}

type Placed = Extract<Target, { type: "placement" | "inner" }>;

/** 놓은 컴포넌트와 그 안쪽 요소: 소속, 여기서 바꾸는 값, 원본에서 정한 값 */
export function PlacedSections({
  editor,
  target,
}: {
  editor: SpecEditor;
  target: Placed;
}) {
  const original = useOriginal(editor, target.key);
  const element = editor.expansion.spec.elements[target.path];
  if (!(element && target.component)) return null;
  const placement = target.type === "placement";
  // 묶음에서는 크기만, 안쪽 요소에서는 글자만 바꾼다.
  const content = !placement || target.single;
  const relative = target.type === "inner" ? target.relative : "";
  return (
    <>
      <OwnerSection component={target.component} />
      {placement && <PositionSection editor={editor} />}
      {(placement || isTextual(element)) && (
        <PanelSection title="여기서 바꾸는 값">
          {content && (
            <OverrideRows
              editor={editor}
              path={target.path}
              relative={relative}
              original={original(target.path)}
            />
          )}
          {placement &&
            (["width", "height"] as const).map((dimension) => (
              <SizeOverride
                key={dimension}
                editor={editor}
                path={target.path}
                dimension={dimension}
                original={original(target.path)?.props[dimension]}
              />
            ))}
        </PanelSection>
      )}
      <OriginValues element={element} size={!placement} />
    </>
  );
}
