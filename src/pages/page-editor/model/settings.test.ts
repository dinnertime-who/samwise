import { describe, expect, it } from "vitest";
import {
  createComponent,
  createElement,
  createPage,
  expandSpec,
  insertElement,
  pageHost,
  parseDocument,
  removeElement,
  serializeDocument,
} from "../../../shared/ui-spec";
import { fitScale } from "./screen";
import {
  orphanSettings,
  setElementSetting,
  skippedBy,
  staleUnder,
} from "./settings";

/** 컨테이너 안에 텍스트 하나를 둔 컴포넌트를 놓은 페이지 */
function setup() {
  const card = createComponent({
    name: "카드",
    category: "",
    type: "Container",
  });
  const added = insertElement(card, {
    element: createElement("Text"),
    key: "title",
  });
  if (!added.ok) throw new Error("insert");
  const placed = insertElement(createPage({ name: "로그인" }), {
    element: {
      type: "Component",
      props: { componentId: card.id, width: null, overrides: {} },
      children: [],
    },
    key: "card",
  });
  if (!placed.ok) throw new Error("insert");
  const component = { owner: "web", document: added.document };
  const library = { projects: [], components: [component], unreadable: [] };
  const expand = (page = placed.document) =>
    expandSpec(library, pageHost(page, "web"));
  /** 원본에서 텍스트를 뺀 뒤 펼친 것 */
  const emptied = (page = placed.document) =>
    expandSpec(
      { ...library, components: [{ owner: "web", document: card }] },
      pageHost(page, "web"),
    );
  return { page: placed.document, expand, emptied };
}

describe("요소별 설정", () => {
  it("저장한 모양이 형식 검사를 지나고, 비운 값은 남지 않는다", () => {
    const { page } = setup();
    let next = setElementSetting(page, "card/title", { mark: "dynamicText" });
    next = setElementSetting(next, "card/title", { selector: "#title" });
    const read = parseDocument("page", serializeDocument(next));
    expect(read.ok && read.document.elementSettings).toEqual({
      "card/title": { selector: "#title", mark: "dynamicText" },
    });

    next = setElementSetting(next, "card/title", { mark: null });
    expect(next.elementSettings).toEqual({
      "card/title": { selector: "#title" },
    });
    next = setElementSetting(next, "card/title", { selector: "  " });
    expect(next.elementSettings).toEqual({});
  });

  it("바깥이 비교 제외나 변하는 목록이면 안쪽은 검사하지 않는다", () => {
    const { page, expand } = setup();
    expect(skippedBy(page, expand(), "card/title")).toBeNull();
    for (const mark of ["excluded", "dynamicList"] as const) {
      const marked = setElementSetting(page, "card", { mark });
      expect(skippedBy(marked, expand(marked), "card/title")).toBe(mark);
      expect(skippedBy(marked, expand(marked), "card")).toBeNull();
    }
  });

  it("요소를 지우면 안쪽의 설정도 함께 지워진다", () => {
    const { page } = setup();
    const marked = setElementSetting(page, "card/title", { mark: "excluded" });
    const removed = removeElement(marked, "card");
    expect(removed.ok && removed.document.elementSettings).toEqual({});
  });

  it("원본에서 없어진 안쪽 요소의 설정은 놓은 자리에 보인다", () => {
    const { page, emptied } = setup();
    const marked = setElementSetting(page, "card/title", { mark: "excluded" });
    const expansion = emptied(marked);
    expect(staleUnder(expansion, "card")).toEqual(["card/title"]);
    expect(orphanSettings(expansion)).toEqual([]);
  });

  it("놓은 자리까지 없는 설정은 따로 보인다", () => {
    const { page, expand } = setup();
    const marked = setElementSetting(page, "gone/title", { mark: "excluded" });
    expect(orphanSettings(expand(marked))).toEqual(["gone/title"]);
  });
});

describe("줄여 보이는 비율", () => {
  it("여백을 두고 다 들어가게 줄이며, 키우지는 않는다", () => {
    const viewport = { width: 1440, height: 900 };
    expect(fitScale(viewport, { width: 816, height: 816 })).toBe(0.5);
    expect(fitScale(viewport, { width: 3000, height: 2000 })).toBe(1);
    expect(fitScale(viewport, { width: 3000, height: 546 })).toBe(0.5);
  });
});
