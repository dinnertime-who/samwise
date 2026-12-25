import {
  ActionProvider,
  Renderer,
  StateProvider,
  VisibilityProvider,
} from "@json-render/react";
import {
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { ElementPath, Expansion } from "../index.ts";
import baseStyle from "./base.css?inline";
import { registry } from "./components.tsx";
import { type RenderOptions, toRenderSpec } from "./render-spec.ts";

export interface SpecFrameHandle {
  host: HTMLElement;
  root: ShadowRoot;
  /** 그 경로의 요소 */
  find(path: ElementPath): HTMLElement | null;
  /** 화면 좌표에서 가장 안쪽 요소의 경로 */
  pathAt(clientX: number, clientY: number): ElementPath | null;
  /** 화면 좌표에 겹쳐 있는 요소들. 위에 그려진 것이 먼저다. */
  pathsAt(clientX: number, clientY: number): ElementPath[];
}

export interface SpecFrameProps extends RenderOptions {
  expansion: Expansion;
  /** "content"면 내용만큼이다 */
  width: number | "content";
  minHeight: number;
  /** 편집 화면에서 빈 컨테이너를 점선 상자로 보여준다. 실제 모습에는 없는 크기다. */
  showEmpty?: boolean;
  /** 설계를 그리는 언어. 없으면 이 문서의 언어다 */
  lang?: string;
  /** 그림자 영역을 만든 다음에 채워진다 */
  ref?: Ref<SpecFrameHandle | null>;
}

function createHandle(host: HTMLElement, root: ShadowRoot): SpecFrameHandle {
  const pathOf = (hit: Element) =>
    root.contains(hit)
      ? (hit.closest("[data-path]")?.getAttribute("data-path") ?? null)
      : null;
  return {
    host,
    root,
    find: (path) =>
      root.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`),
    pathAt: (clientX, clientY) => {
      const hit = root.elementFromPoint(clientX, clientY);
      return hit && pathOf(hit);
    },
    pathsAt: (clientX, clientY) => {
      const hits = root.elementsFromPoint(clientX, clientY);
      return [...new Set(hits.flatMap((hit) => pathOf(hit) ?? []))];
    },
  };
}

/**
 * 편집, 재생, 설계 페이지가 함께 쓰는 그리는 틀. 호스트의 스타일은 모두 초기화하므로
 * 위치나 배율은 바깥에 감싼 요소에 준다.
 */
export function SpecFrame({
  expansion,
  width,
  minHeight,
  interactive,
  unresolvedLabel,
  values,
  showEmpty = false,
  lang = document.documentElement.lang,
  ref,
}: SpecFrameProps) {
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot | null>(null);

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    setRoot(element.shadowRoot ?? element.attachShadow({ mode: "open" }));
  }, []);

  useImperativeHandle<SpecFrameHandle | null, SpecFrameHandle | null>(
    ref,
    () => (root && host.current ? createHandle(host.current, root) : null),
    [root],
  );

  const spec = useMemo(
    () => toRenderSpec(expansion, { interactive, unresolvedLabel, values }),
    [expansion, interactive, unresolvedLabel, values],
  );

  return (
    <div ref={host}>
      {root &&
        createPortal(
          <>
            <style>{baseStyle}</style>
            {/* 호스트의 `all: initial`은 언어도 되돌린다. 언어에 따라 기본 글꼴이 다르다. */}
            <div
              lang={lang}
              className={showEmpty ? "sw-frame sw-show-empty" : "sw-frame"}
              style={{
                width: width === "content" ? "max-content" : width,
                minHeight,
              }}
            >
              <StateProvider>
                <VisibilityProvider>
                  <ActionProvider>
                    <Renderer spec={spec} registry={registry} />
                  </ActionProvider>
                </VisibilityProvider>
              </StateProvider>
            </div>
          </>,
          root,
        )}
    </div>
  );
}
