import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { Button, Icon, Truncate } from "../../../shared/ui";
import type { ElementPath } from "../../../shared/ui-spec";
import {
  SpecFrame,
  type SpecFrameHandle,
} from "../../../shared/ui-spec/render";
import { type SpecContext, unresolvedText } from "../../edit-spec";
import { targetRows } from "../model/targets";

/** 고를 수 있는 것. "input"은 글자를 넣을 입력창만이다. */
export type TargetKind = "any" | "input";

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 그린 페이지에서 그 요소의 자리. 배율을 곱한 화면 px 이다. */
function useBox(
  handle: SpecFrameHandle | null,
  stage: HTMLElement | null,
  path: ElementPath | null,
  scale: number,
): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 배율이 바뀌면 다시 잰다
  useEffect(() => {
    const element = path ? handle?.find(path) : null;
    if (!element || !stage) {
      setBox(null);
      return;
    }
    const at = element.getBoundingClientRect();
    const origin = stage.getBoundingClientRect();
    setBox({
      left: at.left - origin.left,
      top: at.top - origin.top,
      width: at.width,
      height: at.height,
    });
  }, [handle, stage, path, scale]);
  return box;
}

/** 페이지의 실제 모습에서 누르거나 요소 목록에서 대상을 고르는 창 */
export function TargetPicker({
  title,
  context,
  width,
  height,
  kind,
  current,
  onPick,
  onClose,
}: {
  title: string;
  context: SpecContext;
  width: number;
  height: number;
  kind: TargetKind;
  current: ElementPath | null;
  onPick: (path: ElementPath) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [handle, setHandle] = useState<SpecFrameHandle | null>(null);
  const [areaWidth, setAreaWidth] = useState(0);
  const [hover, setHover] = useState<ElementPath | null>(null);
  const [refused, setRefused] = useState(false);
  const rows = useMemo(() => targetRows(context), [context]);
  const scale = areaWidth ? Math.min(1, (areaWidth - 32) / width) : 0.5;
  const [pageHeight, setPageHeight] = useState(height);
  const marked = useBox(handle, stage, hover ?? current, scale);
  const allowed = (path: ElementPath) =>
    kind === "any" || context.expansion.spec.elements[path]?.type === "Input";

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const wanted =
      list.current?.querySelector<HTMLElement>("[aria-current=true]") ??
      list.current?.querySelector<HTMLElement>("button:not([aria-disabled])");
    wanted?.focus();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!area) return;
    const observer = new ResizeObserver(() => setAreaWidth(area.clientWidth));
    observer.observe(area);
    return () => observer.disconnect();
  }, [area]);

  useEffect(() => {
    const host = handle?.host;
    if (!host) return;
    const observer = new ResizeObserver(() => setPageHeight(host.offsetHeight));
    observer.observe(host);
    return () => observer.disconnect();
  }, [handle]);

  const pick = (path: ElementPath) => {
    if (!allowed(path)) {
      setRefused(true);
      return;
    }
    onPick(path);
    onClose();
  };
  const hit = (event: PointerEvent) =>
    handle?.pathAt(event.clientX, event.clientY) ?? null;

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto flex h-[calc(100vh-64px)] w-[calc(100vw-64px)] max-w-295 flex-col rounded-box bg-panel text-ink"
    >
      <div className="flex h-12 shrink-0 items-center gap-3 border-line border-b px-4">
        <h2 className="min-w-0 flex-1 truncate font-semibold text-title">
          {title}
        </h2>
        <p role="status" className="text-label text-sub">
          {kind === "input" &&
            (refused
              ? "입력창만 고를 수 있습니다."
              : "글자를 넣을 입력창을 고릅니다.")}
        </p>
        <Button size="lg" onClick={onClose}>
          취소
        </Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div
          ref={setArea}
          className="min-w-0 flex-1 overflow-auto bg-canvas p-4"
        >
          <div
            className="relative mx-auto"
            style={{ width: width * scale, height: pageHeight * scale }}
          >
            {/* biome-ignore lint/a11y/noStaticElementInteractions: 키보드는 옆의 요소 목록으로 고른다 */}
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: 위와 같다 */}
            <div
              ref={setStage}
              data-target-stage
              className="absolute inset-0 cursor-pointer select-none"
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={(event) => setHover(hit(event))}
              onPointerLeave={() => setHover(null)}
              onClick={(event) => {
                const path = handle?.pathAt(event.clientX, event.clientY);
                if (path) pick(path);
              }}
            >
              <div
                className="bg-panel"
                style={{
                  width,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
              >
                <SpecFrame
                  ref={setHandle}
                  expansion={context.expansion}
                  width={width}
                  minHeight={height}
                  interactive={false}
                  unresolvedLabel={unresolvedText}
                />
              </div>
              {marked && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute outline-2 outline-design outline-solid ring-1 ring-panel"
                  style={marked}
                />
              )}
            </div>
          </div>
        </div>
        <ul
          ref={list}
          aria-label="요소 목록"
          className="w-72 shrink-0 overflow-y-auto border-line border-l py-2"
        >
          {rows.map((row) => (
            <li key={row.path}>
              <button
                type="button"
                data-target-path={row.path}
                aria-current={row.path === current ? true : undefined}
                aria-disabled={allowed(row.path) ? undefined : true}
                aria-label={row.name}
                onClick={() => pick(row.path)}
                onFocus={() => setHover(row.path)}
                onMouseEnter={() => setHover(row.path)}
                className="flex h-7 w-full items-center gap-2 pr-3 text-left hover:bg-chrome focus-visible:-outline-offset-2 aria-disabled:text-sub aria-[current=true]:bg-pick aria-[current=true]:font-semibold"
                style={{ paddingLeft: 16 + row.depth * 18 }}
              >
                <Icon name={row.icon} size={14} />
                <Truncate text={row.label} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
