import type {
  Box,
  DesignElement,
  Measured,
} from "../../src/shared/inspection/index.ts";

export interface Shown {
  design: Box;
  actual: Box;
  /** 요소의 상자 대신 글자가 그려진 자리를 보는지 */
  byText: boolean;
}

const drawn = ({ text }: Measured) => (text && !text.entered ? text.box : null);

const boxless = ({ background, borders, shadows }: Measured) =>
  !background && shadows.length === 0 && !Object.values(borders).some(Boolean);

/**
 * 눈에 보이는 자리. 설계와 실제 모두 칠하는 것이 없는 컨테이너는 보이는 자리가 없어 null이다.
 * 텍스트와 칠하는 것이 없는 버튼은 글자가 그려진 자리를 보고, 그려진 글자가 한쪽이라도 없으면
 * 요소의 상자를 본다. 변하는 목록과 비교 제외는 언제나 요소의 상자다.
 */
export function shownBoxes(
  { type, mark }: DesignElement,
  { design, actual }: { design: Measured; actual: Measured },
): Shown | null {
  const box = { design: design.box, actual: actual.box, byText: false };
  if (mark === "dynamicList" || mark === "excluded") return box;
  const unpainted = boxless(design) && boxless(actual);
  if (type === "Container") return unpainted ? null : box;
  const wanted = drawn(design);
  const found = drawn(actual);
  const byText = type === "Text" || (type === "Button" && unpainted);
  return byText && wanted && found
    ? { design: wanted, actual: found, byText }
    : box;
}
