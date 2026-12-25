import type { ReactNode } from "react";
import { PanelSection } from "../../../../shared/ui";
import {
  type BaseElement,
  type Color,
  isPainted,
  isTextual,
  type Size,
} from "../../../../shared/ui-spec";
import { describePadding } from "../../model/values.ts";
import { ALIGN_OPTIONS } from "./text-fields.tsx";

function size(value: Size): string {
  if (value.mode === "fixed") return `${value.value}`;
  return value.mode === "fill" ? "채우기" : "내용";
}

function Swatch({ color }: { color: Color | null }) {
  if (!color) return "없음";
  return (
    <span className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="size-3.5 shrink-0 rounded-sm border border-foreground/15"
        // 사용자가 고른 색이라 테마의 역할 이름이 없다.
        style={{ backgroundColor: color }}
      />
      {color.toUpperCase()}
    </span>
  );
}

type Row = [string, ReactNode];

const DIRECTION = { none: "자유", vertical: "세로", horizontal: "가로" };

function contentRows(element: BaseElement): Row[] {
  if (element.type === "Container") {
    const { direction, gap } = element.props;
    return [
      ["배치", DIRECTION[direction]],
      ...(direction === "none" ? [] : [["간격", gap] as Row]),
    ];
  }
  if (element.type === "Line" || element.type === "Icon") {
    return [["색", <Swatch key="color" color={element.props.color} />]];
  }
  if (!isTextual(element)) return [];
  const { fontFamily, fontSize, fontWeight, color, textAlign } = element.props;
  return [
    ["글꼴", fontFamily],
    ["크기와 굵기", `${fontSize}, ${fontWeight}`],
    ["글자색", <Swatch key="color" color={color} />],
    ["글자 정렬", ALIGN_OPTIONS.find((o) => o.value === textAlign)?.label],
  ];
}

function paintRows(element: BaseElement): Row[] {
  if (!isPainted(element)) return [];
  const { props } = element;
  const { background, border, shadow } = props;
  return [
    ...("padding" in props
      ? [["안쪽 여백", describePadding(props.padding)] as Row]
      : []),
    ["배경", <Swatch key="background" color={background} />],
    [
      "테두리",
      border ? `${border.width}, ${border.color.toUpperCase()}` : "없음",
    ],
    ...("radius" in props ? [["둥글기", props.radius] as Row] : []),
    ["그림자", shadow ? `${shadow.x}, ${shadow.y}, ${shadow.blur}` : "없음"],
  ];
}

/** 여기서 바꿀 수 없어 원본이 정한 대로 그리는 값 */
export function OriginValues({
  element,
  size: withSize,
}: {
  element: BaseElement;
  /** 크기를 여기서 바꿀 수 없을 때만 함께 적는다. */
  size: boolean;
}) {
  const { width, height } = element.props;
  const rows: Row[] = [
    ...(withSize
      ? ([
          ["너비", size(width)],
          ["높이", size(height)],
        ] satisfies Row[])
      : []),
    ...paintRows(element),
    ...contentRows(element),
  ];
  return (
    <PanelSection title="원본에서 정한 값">
      <dl>
        {rows.map(([name, value]) => (
          <div key={name} className="flex min-h-6.5 items-center">
            <dt className="w-18 shrink-0 text-muted-foreground">{name}</dt>
            <dd className="min-w-0 break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </PanelSection>
  );
}
