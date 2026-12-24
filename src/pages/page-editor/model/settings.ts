import { parentPath } from "../../../features/edit-spec";
import {
  allowedMarks,
  type BaseElementType,
  type ElementMark,
  type ElementPath,
  type ElementSetting,
  type Expansion,
  isWithinPath,
  type PageDocument,
} from "../../../shared/ui-spec";

export const MARK_LABEL: Record<ElementMark, string> = {
  dynamicText: "변하는 글자",
  dynamicList: "변하는 목록",
  excluded: "비교 제외",
};

type Choice = ElementMark | "none";

/** 그 종류의 요소에서 고를 수 있는 설정 */
export function choicesFor(
  type: BaseElementType,
): { value: Choice; label: string }[] {
  return [
    { value: "none", label: "그대로 비교" },
    ...allowedMarks(type).map((mark) => ({
      value: mark,
      label: MARK_LABEL[mark],
    })),
  ];
}

/** `patch`의 값으로 바꾼다. 빈 값은 빼고, 남는 것이 없으면 항목을 지운다. */
export function setElementSetting(
  page: PageDocument,
  path: ElementPath,
  patch: { mark?: ElementMark | null; selector?: string },
): PageDocument {
  const { [path]: current, ...others } = page.elementSettings;
  const mark = patch.mark === undefined ? current?.mark : patch.mark;
  const selector = patch.selector ?? current?.selector;
  const next: ElementSetting = {
    ...(selector?.trim() && { selector }),
    ...(mark && { mark }),
  };
  const elementSettings =
    Object.keys(next).length > 0 ? { ...others, [path]: next } : others;
  return { ...page, elementSettings };
}

export function removeElementSetting(
  page: PageDocument,
  path: ElementPath,
): PageDocument {
  const { [path]: _, ...elementSettings } = page.elementSettings;
  return { ...page, elementSettings };
}

/** 바깥 요소의 설정 때문에 검사하지 않는 요소면 그 설정 */
export function skippedBy(
  page: PageDocument,
  expansion: Expansion,
  path: ElementPath,
): "excluded" | "dynamicList" | null {
  for (
    let outer = parentPath(expansion, path);
    outer !== null;
    outer = parentPath(expansion, outer)
  ) {
    const mark = page.elementSettings[outer]?.mark;
    if (mark === "excluded" || mark === "dynamicList") return mark;
  }
  return null;
}

/** 고른 설정이 검사하는 것 */
export function checkedText(type: BaseElementType, choice: Choice): string {
  if (choice === "dynamicText") {
    return "글자 내용만 빼고 위치, 크기, 글꼴, 색, 잘림을 검사합니다.";
  }
  if (choice === "dynamicList") {
    return "시작 위치와 너비만 검사합니다. 안의 요소는 검사하지 않습니다.";
  }
  if (choice === "excluded") {
    return type === "Container"
      ? "위치와 크기만 검사합니다. 안의 요소는 검사하지 않습니다."
      : "위치와 크기만 검사합니다.";
  }
  if (type === "Container") {
    return "위치, 크기, 모양을 검사합니다. 배경, 테두리, 그림자가 없으면 위치와 크기는 빼고, 안의 요소를 저마다 검사합니다.";
  }
  return "글자, 위치, 크기, 글꼴, 색, 잘림을 검사합니다.";
}

/** 선택자를 비웠을 때 실제 페이지에서 요소를 찾는 방법 */
export function lookupText(
  type: BaseElementType,
  mark: ElementMark | undefined,
): string {
  const id = "비우면 data-samwise-id로";
  if (type === "Input") return `${id}, 없으면 라벨로 찾습니다.`;
  if (type === "Container" || mark === "dynamicText")
    return `${id}만 찾습니다.`;
  return type === "Button"
    ? `${id}, 없으면 버튼이나 링크의 이름으로 찾습니다.`
    : `${id}, 없으면 글자 내용으로 찾습니다.`;
}

/**
 * 요소 목록의 줄에 붙이는 설정. 접혀 안 보이는 안쪽의 것은 놓은 자리에 알린다. 자리에 표시가
 * 있으면 그것만 붙인다. 태그 둘이면 이름이 가려진다.
 */
export function settingNotes(
  page: PageDocument,
  path: ElementPath,
  inner: boolean,
): { text: string; icon?: "target" }[] {
  const own = page.elementSettings[path];
  const within =
    inner &&
    !own?.mark &&
    Object.keys(page.elementSettings).some(
      (other) => other !== path && isWithinPath(other, path),
    );
  return [
    ...(own?.selector
      ? [{ text: "선택자 지정", icon: "target" as const }]
      : []),
    ...(own?.mark ? [{ text: MARK_LABEL[own.mark] }] : []),
    ...(within ? [{ text: "안쪽 설정" }] : []),
  ];
}

/** 없어진 요소에 남은 설정 가운데 `under`의 안쪽에 있던 것 */
export function staleUnder(
  expansion: Expansion,
  under: ElementPath,
): ElementPath[] {
  return staleSettings(expansion).filter((path) => isWithinPath(path, under));
}

/** 바깥의 요소까지 없어져 보여줄 자리가 없는 설정 */
export function orphanSettings(expansion: Expansion): ElementPath[] {
  const present = Object.keys(expansion.spec.elements);
  return staleSettings(expansion).filter(
    (path) => !present.some((element) => isWithinPath(path, element)),
  );
}

function staleSettings({ stale }: Expansion): ElementPath[] {
  return stale
    .filter((item) => item.type === "elementSetting")
    .map((item) => item.path);
}

export function describeSetting({ mark, selector }: ElementSetting): string {
  return [mark && MARK_LABEL[mark], selector && `선택자 ${selector}`]
    .filter(Boolean)
    .join(", ");
}
