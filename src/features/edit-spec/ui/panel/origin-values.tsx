import type { ReactNode } from "react";
import { PanelSection } from "../../../../shared/ui";
import type { BaseElement, Color, Size } from "../../../../shared/ui-spec";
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

function textRows(element: BaseElement): Row[] {
  if (element.type === "Container") {
    const { direction, gap } = element.props;
    return [
      ["쌓는 방향", direction === "vertical" ? "세로" : "가로"],
      ["간격", gap],
    ];
  }
  const { fontFamily, fontSize, fontWeight, color, textAlign } = element.props;
  return [
    ["글꼴", fontFamily],
    ["크기와 굵기", `${fontSize}, ${fontWeight}`],
    ["글자색", <Swatch key="color" color={color} />],
    ["글자 정렬", ALIGN_OPTIONS.find((o) => o.value === textAlign)?.label],
  ];
}

/** 여기서 바꿀 수 없어 원본이 정한 대로 그리는 값 */
export function OriginValues({
  element,
  width,
}: {
  element: BaseElement;
  /** 너비를 여기서 바꿀 수 없을 때만 함께 적는다. */
  width: boolean;
}) {
  const { height, padding, background, border, radius, shadow } = element.props;
  const rows: Row[] = [
    ...(width ? [["너비", size(element.props.width)] as Row] : []),
    ["높이", size(height)],
    ["안쪽 여백", describePadding(padding)],
    ["배경", <Swatch key="background" color={background} />],
    [
      "테두리",
      border ? `${border.width}, ${border.color.toUpperCase()}` : "없음",
    ],
    ["둥글기", radius],
    ["그림자", shadow ? `${shadow.x}, ${shadow.y}, ${shadow.blur}` : "없음"],
    ...textRows(element),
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
