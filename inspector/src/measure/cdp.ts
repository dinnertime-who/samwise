import type { CDPSession } from "playwright-core";
import type { RawBox } from "./raw.ts";

/** 요소에 실제로 그려진 것. 입력창의 글자는 브라우저가 만든 안쪽 요소에 있다. */
export interface Drawn {
  fonts: string[];
  /** 화면 좌표의 글자 영역. 입력창에만 채운다 */
  box: RawBox | null;
}

/** `DOM.describeNode`가 주는 노드 가운데 읽는 것 */
interface Node {
  nodeType: number;
  nodeValue: string;
  backendNodeId: number;
  children?: Node[];
  shadowRoots?: Node[];
}

function descendants(node: Node): Node[] {
  const children = [...(node.children ?? []), ...(node.shadowRoots ?? [])];
  return [node, ...children.flatMap(descendants)];
}

const isText = (node: Node) =>
  node.nodeType === 3 && node.nodeValue.trim() !== "";

async function fontsOf(
  session: CDPSession,
  nodeIds: number[],
): Promise<string[]> {
  const names = new Set<string>();
  for (const nodeId of nodeIds) {
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", {
      nodeId,
    });
    for (const font of fonts) names.add(font.familyName);
  }
  return [...names].sort();
}

function union(quads: number[][]): RawBox | null {
  const xs = quads.flatMap((quad) => quad.filter((_, i) => i % 2 === 0));
  const ys = quads.flatMap((quad) => quad.filter((_, i) => i % 2 === 1));
  if (xs.length === 0) return null;
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** 입력창 안쪽까지 들어가 글자를 담은 노드를 읽는다. 비밀번호 입력창에는 쓰지 않는다. */
async function readField(
  session: CDPSession,
  objectId: string,
): Promise<Drawn> {
  const { node } = await session.send("DOM.describeNode", {
    objectId,
    depth: -1,
    pierce: true,
  });
  const nodes = descendants(node);
  const texts = nodes.filter(isText);
  // 글꼴은 글자를 담은 요소에 묻는다. 요소가 아닌 조각에 든 글자는 입력창에 묻는다.
  const owners = nodes
    .filter((owner) => owner.children?.some(isText))
    .map((owner) => (owner.nodeType === 1 ? owner : node));
  const { nodeIds } = await session.send(
    "DOM.pushNodesByBackendIdsToFrontend",
    {
      backendNodeIds: owners.map((owner) => owner.backendNodeId),
    },
  );
  const quads: number[][] = [];
  for (const { backendNodeId } of texts) {
    const found = await session.send("DOM.getContentQuads", { backendNodeId });
    quads.push(...found.quads);
  }
  return { fonts: await fontsOf(session, nodeIds), box: union(quads) };
}

async function readProbe(session: CDPSession, index: number): Promise<Drawn> {
  const { result } = await session.send("Runtime.evaluate", {
    expression: `window.__samwiseProbe[${index}]`,
  });
  const { objectId } = result;
  if (!objectId) throw new Error("글꼴을 읽을 요소가 없습니다");
  const { nodeId } = await session.send("DOM.requestNode", { objectId });
  const { node } = await session.send("DOM.describeNode", { nodeId });
  if (["INPUT", "TEXTAREA", "SELECT"].includes(node.nodeName)) {
    return readField(session, objectId);
  }
  return { fonts: await fontsOf(session, [nodeId]), box: null };
}

/** `readPage`가 남긴 요소마다 실제 그려진 글꼴을 읽는다. */
export async function readDrawn(
  session: CDPSession,
  count: number,
): Promise<Drawn[]> {
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  await session.send("DOM.getDocument", { depth: 0 });
  const drawn: Drawn[] = [];
  for (let index = 0; index < count; index += 1) {
    drawn.push(await readProbe(session, index));
  }
  return drawn;
}
