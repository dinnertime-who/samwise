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
 * 눈에 보이는 자리. 텍스트와, 설계와 실제 모두 칠하는 것이 없는 버튼은 상자가 보이지 않아
 * 글자가 그려진 자리를 본다. 그려진 글자가 한쪽이라도 없으면 요소의 상자다.
 */
export function shownBoxes(
  element: DesignElement,
  { design, actual }: { design: Measured; actual: Measured },
): Shown {
  const invisible =
    element.type === "Text" ||
    (element.type === "Button" && boxless(design) && boxless(actual));
  const wanted = drawn(design);
  const found = drawn(actual);
  if (invisible && wanted && found) {
    return { design: wanted, actual: found, byText: true };
  }
  return { design: design.box, actual: actual.box, byText: false };
}
