import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type AnyDocument,
  parseDocument,
  serializeDocument,
} from "../../src/shared/ui-spec/index.ts";
import {
  type Documents,
  filePaths,
  prepareRequest,
  type RequestOptions,
  WORKSPACE,
} from "../test/workspace-request.ts";
import { makePlan } from "./plan.ts";

function planned(options: Partial<RequestOptions> = {}) {
  const plan = makePlan(
    prepareRequest({ scenarioId: "wrongpassword", ...options }),
  );
  if (!plan.ok) throw new Error(JSON.stringify(plan.refusal));
  return plan;
}

const approvalOf = (edit?: (documents: Documents) => void) =>
  planned({ edit }).plan.approval;

function refusalOf(options: Partial<RequestOptions>) {
  const plan = makePlan(prepareRequest({ scenarioId: "login", ...options }));
  return plan.ok ? null : plan.refusal;
}

/** `login` 페이지에 프로젝트 컴포넌트 `card`를 놓은 요청 */
function withCard() {
  let title: unknown;
  const request = prepareRequest({
    scenarioId: "login",
    edit: (d) => {
      const { spec } = d["pages/login"];
      title = structuredClone(spec.elements.title);
      spec.elements.card = {
        type: "Component",
        props: { componentId: "card", width: null, overrides: {} },
        children: [],
      };
      spec.elements[spec.root].children.push("card");
    },
  });
  request.files.push({
    ref: { kind: "component", projectId: "demo", id: "card" },
    text: serializeDocument({
      formatVersion: 1,
      id: "card",
      name: "카드",
      category: "",
      spec: { root: "title", elements: { title } },
      elementNames: {},
    } as AnyDocument),
  });
  request.projects = [
    { folder: "demo", id: "demo" },
    { folder: "other-folder", id: "other" },
  ];
  return request;
}

describe("읽지 못한 파일", () => {
  const broken = (folder: string) => ({
    path: `projects/${folder}/components/card.json`,
    reason: "invalidJson",
  });

  it("다른 프로젝트의 깨진 컴포넌트는 검수를 막지 않는다", () => {
    const request = withCard();
    request.unreadable = [broken("other-folder")];
    expect(makePlan(request).ok).toBe(true);
  });

  it("어느 프로젝트인지 모르는 깨진 컴포넌트는 id가 같으면 막는다", () => {
    const request = withCard();
    request.unreadable = [broken("unknown-folder")];
    expect(makePlan(request).ok).toBe(false);
  });
});

describe("확인받는 값", () => {
  it("주소, 계정, 단계마다의 경로, 행동, 기대 결과, 대상을 찾는 값만 담는다", () => {
    const target = (
      key: string,
      type: string,
      text: string | null,
      selector: string | null = null,
    ) => ({ key, type, text, selector });
    expect(approvalOf()).toEqual({
      url: "http://localhost:4310",
      accountName: "demo@example.com",
      login: null,
      steps: [
        {
          pageId: "login",
          path: "/login",
          expectations: [],
          actions: [
            {
              type: "fill",
              target: target("email", "Input", "이메일"),
              value: { type: "accountName" },
            },
            {
              type: "fill",
              target: target("password", "Input", "비밀번호"),
              value: { type: "accountPassword" },
            },
            {
              type: "click",
              target: target("toggle", "Button", "비밀번호 보기"),
            },
            { type: "click", target: target("submit", "Button", "로그인") },
          ],
        },
        {
          pageId: "loginerror",
          path: "/login",
          expectations: [
            {
              type: "text",
              target: target(
                "error",
                "Text",
                "이메일 또는 비밀번호가 올바르지 않습니다",
              ),
              text: "올바르지 않습니다",
            },
          ],
          actions: [],
        },
      ],
    });
  });

  it.each<[string, (documents: Documents) => void]>([
    [
      "노드 위치",
      (d) => (d["scenarios/wrongpassword"].steps[0].position.x = 9),
    ],
    ["페이지 위치", (d) => (d["pages/login"].position.x = 9)],
    ["페이지 이름", (d) => (d["pages/login"].name = "새 이름")],
    ["요소 이름", (d) => (d["pages/login"].elementNames.submit = "새 이름")],
    ["시나리오 이름", (d) => (d["scenarios/wrongpassword"].name = "새 이름")],
    ["화면 크기", (d) => (d["scenarios/wrongpassword"].viewport.width = 900)],
    [
      "찾는 데 쓰지 않는 모양",
      (d) => (d["pages/login"].spec.elements.submit.props.radius = 9),
    ],
  ])("%s만 바꾸면 그대로다", (_, edit) => {
    expect(approvalOf(edit)).toEqual(approvalOf());
  });

  const actions = (d: Documents) =>
    d["scenarios/wrongpassword"].connections[0].actions;

  it.each<[string, (documents: Documents) => void]>([
    ["검수 주소의 앞부분 경로", (d) => (d.project.inspectionUrl += "/admin")],
    ["계정", (d) => (d["roles/admin"].accountName = "other@example.com")],
    ["URL 경로", (d) => (d["pages/loginerror"].path = "/error")],
    ["행동의 순서", (d) => actions(d).reverse()],
    ["입력값", (d) => (actions(d)[0].value = { type: "text", text: "a@b.c" })],
    [
      "기대 결과",
      (d) => (d["scenarios/wrongpassword"].steps[1].expectations[0].text = "x"),
    ],
    [
      "대상의 선택자",
      (d) => (d["pages/login"].elementSettings.submit = { selector: "#x" }),
    ],
    [
      "대상의 글자",
      (d) => (d["pages/login"].spec.elements.submit.props.text = "삭제"),
    ],
  ])("%s이 바뀌면 달라진다", (_, edit) => {
    expect(approvalOf(edit)).not.toEqual(approvalOf());
  });

  it("로그인 준비의 행동도 담고, 비밀번호를 쓰면 권한을 알린다", () => {
    const plan = planned({ scenarioId: "dashboard" });
    expect(plan.plan.approval.login?.[0]?.actions).toHaveLength(3);
    expect(plan.plan.display.login?.[0]?.actions).toHaveLength(3);
    expect(plan.account).toEqual({ roleId: "admin" });
    expect(plan.origins).toEqual(["http://localhost:4310"]);
  });
});

describe("시작할 수 없는 검수", () => {
  it("localhost가 아닌 주소는 거절한다", () => {
    expect(refusalOf({ url: "https://example.com" })).toMatchObject({
      nonLocalHost: "example.com",
    });
  });

  it("주소가 없으면 거절한다", () => {
    const edit = (d: Documents) => delete d.project.inspectionUrl;
    expect(refusalOf({ edit })).toMatchObject({ noUrl: true });
  });

  it("형식에 어긋난 페이지는 없는 페이지다", () => {
    const request = prepareRequest({ scenarioId: "login" });
    const files = request.files.map((file) =>
      "id" in file.ref &&
      file.ref.id === "dashboard" &&
      file.ref.kind === "page"
        ? { ...file, text: "{" }
        : file,
    );
    const plan = makePlan({ ...request, files });
    expect(plan.ok ? [] : plan.refusal.problems).toContainEqual(
      expect.objectContaining({ reason: "missingPage", pageId: "dashboard" }),
    );
  });
});

it("저장소의 워크스페이스는 앱이 저장하는 형식 그대로다", () => {
  const kinds = {
    "samwise.json": "workspace",
    "project.json": "project",
    pages: "page",
    roles: "role",
    scenarios: "scenario",
  } as const;
  for (const path of filePaths()) {
    const text = readFileSync(join(WORKSPACE, path), "utf8");
    const parts = path.split("/");
    const key = (parts.at(-2) ?? "") in kinds ? parts.at(-2) : parts.at(-1);
    const parsed = parseDocument(kinds[key as keyof typeof kinds], text);
    expect(parsed.ok && serializeDocument(parsed.document), path).toBe(text);
  }
});
