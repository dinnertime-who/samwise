import { useMemo } from "react";
import { useWorkspace } from "../../../entities/workspace";
import {
  componentHost,
  expandSpec,
  type LibraryComponent,
  type Unresolved,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import { SpecFrame } from "../../../shared/ui-spec/render";

/** 맨 바깥의 너비가 '채우기'일 때 그릴 너비 */
const FILL_WIDTH = 360;

const UNRESOLVED: Record<Unresolved["reason"], string> = {
  missing: "없는 컴포넌트",
  unopenable: "열지 못한 컴포넌트",
  duplicateId: "id가 겹친 컴포넌트",
  otherProject: "다른 프로젝트의 컴포넌트",
  projectInWorkspace: "워크스페이스에 담을 수 없는 프로젝트 컴포넌트",
  cycle: "자기를 담는 컴포넌트",
  tooLarge: "요소가 너무 많아 그리지 않음",
  strayChildren: "자식을 받지 않는 컴포넌트",
};

const unresolvedLabel = ({ reason, componentId }: Unresolved) =>
  `${UNRESOLVED[reason]} (${componentId})`;

export function ComponentPreview({
  component,
  contents,
}: {
  component: LibraryComponent;
  contents: WorkspaceContents;
}) {
  const projectId = useWorkspace((state) =>
    state.view.phase === "open" ? state.view.session.projectId : null,
  );
  const expansion = useMemo(
    () => expandSpec(contents, componentHost(component, projectId)),
    [contents, component, projectId],
  );
  const { spec } = component.document;
  const fill = spec.elements[spec.root]?.props.width;
  const width =
    fill && "mode" in fill && fill.mode === "fill" ? FILL_WIDTH : "content";

  return (
    <div className="flex min-h-full min-w-max items-center justify-center p-8">
      <SpecFrame
        expansion={expansion}
        width={width}
        minHeight={0}
        interactive={false}
        unresolvedLabel={unresolvedLabel}
      />
    </div>
  );
}
