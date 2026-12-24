import { describe, expect, test } from "vitest";
import {
  catalog,
  createElement,
  expandSpec,
  findComponentUsage,
  listAddableComponents,
  pageHost,
  parseDocument,
  planMoveToWorkspace,
  serializeDocument,
} from "./index.ts";
import {
  component,
  container,
  PROJECT,
  page,
  ref,
  text,
  workspace,
} from "./test-fixtures.ts";

/** 카드(컨테이너) 안에 제목 글자, 버튼 컴포넌트, 입력창 */
function cardLibrary() {
  const button = component(null, "button", {
    root: createElement("Button"),
  });
  const card = component(PROJECT, "card", {
    root: container("title", "action", "email"),
    title: text("제목"),
    action: ref("button"),
    email: createElement("Input"),
  });
  card.document.elementNames = { title: "카드 제목" };
  return [button, card];
}

function expandCard(props: Partial<ReturnType<typeof ref>["props"]>) {
  const placed = ref("card");
  Object.assign(placed.props, props);
  const home = page("home", { root: container("card"), card: placed });
  return expandSpec(workspace(cardLibrary(), [home]), pageHost(home, PROJECT));
}

describe("컴포넌트 펼치기", () => {
  test("묶음 안의 요소는 놓은 자리부터 이은 경로를 갖고 컨테이너는 빠진다", () => {
    const { spec, origins } = expandCard({});

    expect(Object.keys(spec.elements).sort()).toEqual([
      "card",
      "card/action",
      "card/email",
      "card/title",
      "root",
    ]);
    expect(spec.elements.card.children).toEqual([
      "card/title",
      "card/action",
      "card/email",
    ]);
    expect(catalog.validate(spec).success).toBe(true);
    expect(origins["card/title"]).toMatchObject({
      name: "카드 제목",
      source: { definedIn: "card", elementKey: "title" },
      placements: [{ elementKey: "card", componentId: "card" }],
    });
    expect(origins["card/action"].source).toEqual({
      definedIn: "button",
      elementKey: "root",
    });
  });

  test("놓은 자리에서 바꾼 글자, 라벨, 종류, 너비를 적용한다", () => {
    const { spec } = expandCard({
      width: { mode: "fixed", value: 320 },
      overrides: {
        title: { text: "$19.99" },
        action: { text: "저장" },
        email: { label: "이메일", placeholder: "a@b.c", inputType: "email" },
      },
    });

    expect(spec.elements.card.props.width).toEqual({
      mode: "fixed",
      value: 320,
    });
    expect(spec.elements["card/title"].props).toMatchObject({ text: "$19.99" });
    expect(spec.elements["card/action"].props).toMatchObject({ text: "저장" });
    expect(spec.elements["card/email"].props).toMatchObject({
      label: "이메일",
      placeholder: "a@b.c",
      inputType: "email",
    });
  });

  test("요소 하나짜리 컴포넌트의 바꾼 값은 빈 경로이고 바깥 값이 이긴다", () => {
    const button = component(null, "button", {
      root: createElement("Button"),
    });
    const inner = ref("button");
    inner.props.overrides = { "": { text: "안쪽" } };
    const wrapper = component(null, "wrapper", { root: inner });
    const placed = ref("wrapper");
    placed.props.overrides = { "": { text: "바깥" } };
    const home = page("home", { root: container("save"), save: placed });
    const library = workspace([button, wrapper], [home]);

    const { spec } = expandSpec(library, pageHost(home, PROJECT));

    expect(spec.elements.save.props).toMatchObject({ text: "바깥" });
  });

  test("없어진 안쪽 요소에 남은 값은 따로 알리고 나머지는 그린다", () => {
    const placed = ref("card");
    placed.props.overrides = { gone: { text: "남음" } };
    const home = page("home", { root: container("card"), card: placed });
    home.elementSettings = { "card/removed": { mark: "excluded" } };

    const result = expandSpec(
      workspace(cardLibrary(), [home]),
      pageHost(home, PROJECT),
    );

    expect(result.unresolved).toEqual([]);
    expect(result.stale).toEqual([
      {
        type: "override",
        path: "card/gone",
        placement: "card",
        fields: ["text"],
      },
      { type: "elementSetting", path: "card/removed" },
    ]);
  });

  test("컨테이너 하나짜리 컴포넌트만 넣은 자식을 그린다", () => {
    const box = component(null, "box", { root: container() });
    const home = page("home", {
      root: container("box", "card"),
      box: ref("box", "inside"),
      inside: text("안"),
      card: ref("card", "stray"),
      stray: text("어긋남"),
    });
    const library = workspace([box, ...cardLibrary()], [home]);

    const { spec, unresolved } = expandSpec(library, pageHost(home, PROJECT));

    expect(spec.elements.box.children).toEqual(["inside"]);
    expect(spec.elements.stray).toBeUndefined();
    expect(unresolved).toEqual([
      {
        reason: "strayChildren",
        path: "card",
        componentId: "card",
        childKeys: ["stray"],
      },
    ]);
  });

  test("직접 고쳐 생긴 순환은 그 자리에서 멈춘다", () => {
    const a = component(null, "a", { root: container("b"), b: ref("b") });
    const b = component(null, "b", { root: container("a"), a: ref("a") });
    const home = page("home", { root: container("x"), x: ref("a") });

    const { unresolved } = expandSpec(
      workspace([a, b], [home]),
      pageHost(home, PROJECT),
    );

    expect(unresolved).toEqual([
      { reason: "cycle", path: "x/b/a", componentId: "a" },
    ]);
  });

  test("서로를 여러 번 담아 기하급수로 느는 파일도 멈추지 않는다", () => {
    const depth = 40;
    const components = Array.from({ length: depth }, (_, level) =>
      component(PROJECT, `c${level}`, {
        root: container("a", "b"),
        a: level + 1 < depth ? ref(`c${level + 1}`) : text(""),
        b: level + 1 < depth ? ref(`c${level + 1}`) : text(""),
      }),
    );
    const home = page("home", { root: container("x"), x: ref("c0") });
    const contents = workspace(components, [home]);

    const { unresolved } = expandSpec(contents, pageHost(home, PROJECT));

    expect(unresolved.map((place) => place.reason)).toContain("tooLarge");
    const last = { projectId: PROJECT, id: `c${depth - 1}` };
    expect(findComponentUsage(contents, last)).toMatchObject({
      projects: [{ projectId: PROJECT, pageIds: ["home"] }],
    });
    expect(
      planMoveToWorkspace(contents, { projectId: PROJECT, id: "c0" }),
    ).toMatchObject({ ok: true });
  });

  test("자기를 담게 되는 컴포넌트는 고를 수 없다", () => {
    const a = component(null, "a", { root: container("b"), b: ref("b") });
    const b = component(null, "b", { root: container() });
    const c = component(null, "c", { root: createElement("Text") });

    const list = listAddableComponents(workspace([a, b, c]), {
      owner: null,
      projectId: PROJECT,
      componentId: "b",
    });

    expect(
      list.map((item) => [item.component.document.id, item.blocked]),
    ).toEqual([
      ["a", "containsSelf"],
      ["b", "containsSelf"],
      ["c", undefined],
    ]);
  });

  test("묶음 안의 요소를 가리키는 값을 저장하고 다시 읽는다", () => {
    const home = page("home", { root: container("card"), card: ref("card") });
    home.elementSettings = { "card/title": { mark: "dynamicText" } };

    const parsed = parseDocument("page", serializeDocument(home));

    expect(parsed).toEqual({ ok: true, document: home });
  });

  test("묶음 안쪽은 너비를 바꿀 수 없다", () => {
    const placed = ref("card");
    const home = page("home", { root: container("card"), card: placed });
    const raw = JSON.parse(serializeDocument(home));
    raw.spec.elements.card.props.overrides = {
      title: { width: { mode: "fill" } },
    };

    expect(parseDocument("page", JSON.stringify(raw))).toMatchObject({
      ok: false,
      reason: "invalidDocument",
    });
  });

  test.each([
    ["visible", { visible: true }],
    ["on", { on: {} }],
    ["repeat", { repeat: {} }],
    ["watch", { watch: {} }],
    ["slots", { slots: {} }],
    ["state", { state: {} }],
    ["$state", { props: { text: { $state: "/x" } } }],
  ])("허용하지 않는 json-render 항목 %s을 거절한다", (name, extra) => {
    const home = page("home", { root: container("t"), t: text("글자") });
    const raw = JSON.parse(serializeDocument(home));
    Object.assign(raw.spec.elements.t, extra);

    const parsed = parseDocument("page", JSON.stringify(raw));

    expect(parsed).toMatchObject({ ok: false, reason: "invalidDocument" });
    expect(!parsed.ok && parsed.issues[0].path).toContain(name);
  });

  test.each([
    ["두 부모", { root: container("a", "b"), a: container("b"), b: text("") }],
    ["순환", { root: container("a"), a: container("root") }],
    ["떨어진 요소", { root: container(), a: text("") }],
    ["없는 자식", { root: container("a") }],
    ["id 형식", { root: container("A"), A: text("") }],
  ])("트리가 아니거나 키가 어긋난 파일을 거절한다: %s", (_, elements) => {
    const home = page("home", { root: container() });
    const raw = { ...home, spec: { root: "root", elements } };

    const parsed = parseDocument("page", JSON.stringify(raw));

    expect(parsed).toMatchObject({ ok: false, reason: "invalidDocument" });
  });
});
