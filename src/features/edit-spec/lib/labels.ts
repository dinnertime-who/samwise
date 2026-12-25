import type { IconName } from "../../../shared/ui/index.ts";
import type {
  BaseElement,
  ElementPath,
  Unresolved,
} from "../../../shared/ui-spec/index.ts";
import { childPaths, componentOf, targetAt } from "../model/target.ts";
import type { SpecContext, Target } from "../model/types.ts";

export const TYPE_LABEL: Record<BaseElement["type"], string> = {
  Container: "프레임",
  Text: "텍스트",
  Button: "버튼",
  Input: "입력창",
  Rectangle: "사각형",
  Ellipse: "원",
  Line: "선",
  Icon: "아이콘",
};

export const TYPE_ICON: Record<BaseElement["type"], IconName> = {
  Container: "frame",
  Text: "text",
  Button: "button",
  Input: "input",
  Rectangle: "box",
  Ellipse: "circle",
  Line: "line",
  Icon: "icon",
};

/** 요소 이름을 붙이지 않았을 때의 이름. 놓은 컴포넌트는 컴포넌트 이름이다. */
export function defaultName(
  context: SpecContext,
  path: ElementPath,
  target: Target | null,
): string {
  if (target?.type === "placement") {
    return target.component?.document.name ?? "없는 컴포넌트";
  }
  // 요소 하나뿐인 컴포넌트의 그 요소는 컴포넌트 자신이다.
  const { spec, name } = context.document;
  const single = Object.keys(spec.elements).length === 1;
  if (context.host.componentId && path === spec.root && single && name) {
    return name;
  }
  const origin = context.expansion.origins[path];
  const placed = origin?.placements.filter((item) => item.path === path).pop();
  if (placed) {
    const component = componentOf(context, placed.componentId);
    if (component) return component.document.name;
  }
  const element = context.expansion.spec.elements[path];
  if (!element) return "";
  // 글자가 있으면 종류보다 글자가 알아보기 쉽다.
  if (element.type === "Text" && element.props.text.trim()) {
    return element.props.text.trim().split("\n")[0];
  }
  return element.type === "Icon"
    ? element.props.name
    : TYPE_LABEL[element.type];
}

export function elementLabel(
  context: SpecContext,
  path: ElementPath,
  target: Target | null,
): string {
  // 문서가 놓은 자리는 문서가 붙인 이름만 쓴다. 원본의 맨 바깥 이름은 컴포넌트 이름에 밀린다.
  const given =
    target?.type === "placement"
      ? context.document.elementNames[target.key]
      : context.expansion.origins[path]?.name;
  return given ?? defaultName(context, path, target);
}

export function elementIcon(
  context: SpecContext,
  path: ElementPath,
  target: Target | null,
): IconName {
  if (target?.type === "placement") {
    if (!target.component) return "component";
    if (!target.single) return "group";
  }
  const element = context.expansion.spec.elements[path];
  return element ? TYPE_ICON[element.type] : "component";
}

const REASONS: Record<Unresolved["reason"], string> = {
  missing: "없는 컴포넌트입니다.",
  unopenable:
    "컴포넌트 파일을 열지 못했습니다. 작업 영역 위의 알림에서 이유를 봐 주세요.",
  duplicateId:
    "id가 같은 컴포넌트가 워크스페이스와 프로젝트에 함께 있습니다. 한쪽 파일을 지우거나 id를 바꿔 주세요.",
  otherProject:
    "다른 프로젝트의 컴포넌트입니다. 워크스페이스로 옮기면 쓸 수 있습니다.",
  projectInWorkspace:
    "워크스페이스 컴포넌트는 프로젝트 컴포넌트를 담을 수 없습니다. 안의 컴포넌트를 워크스페이스로 옮겨 주세요.",
  cycle: "자기 자신을 담고 있어 더 그리지 않았습니다.",
  tooLarge: "요소가 너무 많아 더 그리지 않았습니다.",
  strayChildren:
    "이 컴포넌트는 자식을 받지 않습니다. 원본을 프레임 하나로 두거나 파일에서 자식을 빼 주세요.",
};

/** 그리지 못한 자리에 적는 이유 */
export function unresolvedText({ reason, componentId }: Unresolved): string {
  return `${REASONS[reason]} (${componentId}.json)`;
}

/** 놓은 컴포넌트를 거친 이름. 예: '로그인 카드 / 기본 버튼' */
export function pathName(context: SpecContext, path: ElementPath): string {
  const placements = context.expansion.origins[path]?.placements ?? [];
  return [...new Set([...placements.map((item) => item.path), path])]
    .map((step) => elementLabel(context, step, targetAt(context, step)))
    .join(" / ");
}

export interface ElementRow {
  path: ElementPath;
  label: string;
  icon: IconName;
  type: BaseElement["type"];
  depth: number;
}

/** 묶음 안까지 모두 펼친 요소의 차례 */
export function elementRows(
  context: SpecContext,
  path: ElementPath = context.expansion.spec.root,
  depth = 0,
): ElementRow[] {
  const element = context.expansion.spec.elements[path];
  if (!element) return [];
  const target = targetAt(context, path);
  const row = {
    path,
    label: elementLabel(context, path, target),
    icon: elementIcon(context, path, target),
    type: element.type,
    depth,
  };
  return [
    row,
    ...childPaths(context.expansion, path).flatMap((child) =>
      elementRows(context, child, depth + 1),
    ),
  ];
}
