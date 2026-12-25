/*
 * 1 → 2. 요소마다 자리(x, y), 회전, 불투명도가 생기고 컨테이너는 자유 배치와 자르기를,
 * 놓은 컴포넌트는 높이를 갖는다. 전에 그리던 모습은 그대로다.
 */
type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const POSITION = { x: 0, y: 0, absolute: false };

function addedTo(type: unknown): JsonObject {
  if (type === "Component") return { height: null, ...POSITION };
  const base = { ...POSITION, rotation: 0, opacity: 1 };
  return type === "Container" ? { ...base, clip: false } : base;
}

function upgradeElement(element: unknown): unknown {
  if (!isObject(element) || !isObject(element.props)) return element;
  return { ...element, props: { ...element.props, ...addedTo(element.type) } };
}

export function addPlacement(raw: JsonObject): JsonObject {
  const { spec } = raw;
  if (!isObject(spec) || !isObject(spec.elements)) return raw;
  const elements = Object.fromEntries(
    Object.entries(spec.elements).map(([key, element]) => [
      key,
      upgradeElement(element),
    ]),
  );
  return { ...raw, spec: { ...spec, elements } };
}
