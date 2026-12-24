/* 설계와 다른 요소의 목록 */
import type { Rgba } from "../../../shared/inspection";
import { Button } from "../../../shared/ui";
import type { ElementPath } from "../../../shared/ui-spec";
import type {
  ElementDifference,
  NamedElement,
  ValueRow,
} from "../model/screen.ts";
import type { ValueLine } from "../model/values.ts";

const css = ({ r, g, b, a }: Rgba) => `rgb(${r} ${g} ${b} / ${a})`;

export interface Picking {
  /** 고른 요소 */
  path: ElementPath | null;
  /** 고른 것을 다시 누르면 null */
  onPick(path: ElementPath | null): void;
}

/** 요소 이름. 앞부분은 옅게 적고, 누르면 두 이미지가 그 요소를 보여준다. */
export function ElementName({
  element,
  picking,
  note,
}: {
  element: NamedElement;
  picking: Picking;
  note?: string;
}) {
  const { path, name } = element;
  const picked = picking.path === path;
  const lead = name.slice(0, -1).join(" / ");
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={() => picking.onPick(picked ? null : path)}
      className={`-mx-1.5 block w-[calc(100%+0.75rem)] break-words rounded-md px-1.5 py-0.5 text-left ${picked ? "bg-pick text-pick-ink" : "hover:bg-muted"}`}
    >
      {lead && (
        <span
          className={picked ? "text-muted-foreground" : "text-muted-foreground"}
        >
          {lead} /{" "}
        </span>
      )}
      <span className="font-semibold">{name[name.length - 1]}</span>
      {note && (
        <span
          className={`block ${picked ? "text-muted-foreground" : "text-muted-foreground"}`}
        >
          {note}
        </span>
      )}
    </button>
  );
}

function Value({ lines }: { lines: ValueLine[] }) {
  return (
    <td className="break-words py-0.5 pr-1 align-top">
      {lines.map((line, index) => (
        // 같은 글의 줄이 이어질 수 있어 자리로 구분한다.
        // biome-ignore lint/suspicious/noArrayIndexKey: 순서가 바뀌지 않는다
        <span key={index} className="flex min-w-0 items-start gap-1">
          {line.swatch && (
            <span
              aria-hidden="true"
              className="mt-0.75 size-3.5 shrink-0 rounded-sm border border-foreground/15"
              style={{ background: css(line.swatch) }}
            />
          )}
          <span className="min-w-0 break-words">{line.text}</span>
        </span>
      ))}
    </td>
  );
}

function Values({ rows }: { rows: ValueRow[] }) {
  return (
    <table className="mt-1 w-full table-fixed border-collapse text-left">
      <colgroup>
        <col className="w-16" />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr>
          <td />
          <th className="py-0.5 font-semibold text-design">설계</th>
          <th className="py-0.5 font-semibold text-actual">실제</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((value) => (
          <tr key={value.property}>
            <th className="py-0.5 pr-1 text-left align-top font-normal text-muted-foreground">
              {value.label}
              {value.relativeTo && (
                <span className="block break-words text-xs">
                  '{value.relativeTo}' 기준
                </span>
              )}
            </th>
            <Value lines={value.design} />
            <Value lines={value.actual} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Differences({
  items,
  picking,
  onSetSelector,
}: {
  items: ElementDifference[];
  picking: Picking;
  onSetSelector(path: ElementPath): void;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.path}>
          <ElementName element={item} picking={picking} />
          {item.notFound && (
            <div className="mt-1">
              <p className="mb-1.5 text-actual">
                요소를 찾지 못함. {item.notFound}
              </p>
              <Button size="sm" onClick={() => onSetSelector(item.path)}>
                선택자 지정
              </Button>
            </div>
          )}
          {item.rows.length > 0 && <Values rows={item.rows} />}
        </li>
      ))}
    </ul>
  );
}
