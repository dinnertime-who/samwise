/** 확인 창에 적는 글. 주소, 지난번과 달라진 것, 전체 행동과 기대 결과. */
import {
  type ApprovalAction,
  type ApprovalChanges,
  type ApprovalExpectation,
  type ApprovalTarget,
  approvalChanges,
  type DisplayAction,
  type DisplayExpectation,
  type DisplayStep,
  type ItemChanges,
  type RunPlan,
  type StepChange,
} from "../../../shared/inspection/index.ts";

export function actionText(action: DisplayAction): string {
  if (action.type === "click") return `${action.target.name} 누름`;
  const { value } = action;
  let shown: string;
  if (value.type === "text") shown = `'${value.text}'`;
  else if (value.type === "accountName") shown = "계정 아이디";
  else shown = "계정 비밀번호";
  return `${action.target.name}에 ${shown} 입력`;
}

export function expectationText(item: DisplayExpectation): string {
  if (item.type === "path") return `주소가 ${item.path}`;
  if (item.type === "visible") return `${item.target.name} 보임`;
  return `${item.target.name}에 '${item.text}' 보임`;
}

export interface StepView {
  key: string;
  title: string;
  path: string;
  actions: string[];
  expectations: string[];
}

export interface ChangeLine {
  kind: "추가" | "없어짐" | "바뀜";
  /** 무엇인지. 예: '행동', '기대 결과', 'URL 경로' */
  subject: string;
  text: string;
  /** 글만으로 차이가 안 보일 때 대상을 찾는 값의 차이 */
  detail?: string;
}

export interface ChangeGroup {
  key: string;
  title: string;
  lines: ChangeLine[];
}

const stepTitle = (step: DisplayStep, index: number) =>
  `${index + 1}. ${step.pageName || "이름 없음"}`;

export function stepViews(steps: DisplayStep[]): StepView[] {
  return steps.map((step, index) => ({
    key: step.stepId,
    title: stepTitle(step, index),
    path: step.path,
    actions: step.actions.map(actionText),
    expectations: step.expectations.map(expectationText),
  }));
}

type Target = ApprovalTarget | undefined;

const targetOf = (
  item: ApprovalAction | ApprovalExpectation | undefined,
): Target => (item && "target" in item ? item.target : undefined);

function targetDetail(before: Target, after: Target): string {
  if (!before || !after) return "대상을 찾는 값이 바뀌었습니다.";
  const parts: string[] = [];
  const named = (value: string | null) => (value ? `'${value}'` : "없음");
  if (before.selector !== after.selector) {
    parts.push(`선택자 ${named(before.selector)} → ${named(after.selector)}`);
  }
  if (before.text !== after.text) {
    parts.push(`글자 ${named(before.text)} → ${named(after.text)}`);
  }
  if (before.type !== after.type) {
    parts.push(`종류 ${before.type} → ${after.type}`);
  }
  if (before.key !== after.key) {
    parts.push(`요소 ${before.key} → ${after.key}`);
  }
  return parts.join(", ") || "대상을 찾는 값이 바뀌었습니다.";
}

interface Items {
  subject: string;
  changes: ItemChanges;
  before: { text: string; target: Target }[];
  after: { text: string; target: Target }[];
}

/** 같은 자리에서 없어지고 생긴 것은 '바뀜' 하나로 적는다. */
function itemLines({ subject, changes, before, after }: Items): ChangeLine[] {
  const added = new Set(changes.added);
  const lines: ChangeLine[] = [];
  for (const at of changes.removed) {
    const old = before[at];
    const now = added.has(at) ? after[at] : undefined;
    if (!old) continue;
    if (!now) {
      lines.push({ kind: "없어짐", subject, text: old.text });
      continue;
    }
    added.delete(at);
    lines.push(
      old.text === now.text
        ? {
            kind: "바뀜",
            subject,
            text: now.text,
            detail: targetDetail(old.target, now.target),
          }
        : { kind: "바뀜", subject, text: `${old.text} → ${now.text}` },
    );
  }
  for (const at of added) {
    const now = after[at];
    if (now) lines.push({ kind: "추가", subject, text: now.text });
  }
  return lines;
}

function groupTitle(
  { before, after }: StepChange,
  previous: RunPlan,
  plan: RunPlan,
  part: "steps" | "login",
): string {
  const old = before === null ? undefined : previous.display[part]?.[before];
  const now = after === null ? undefined : plan.display[part]?.[after];
  let title = "";
  if (now && after !== null) {
    title = stepTitle(now, after) + (old ? "" : " (새 단계)");
  } else if (old && before !== null) {
    title = `${stepTitle(old, before)} (없어진 단계)`;
  }
  return part === "login" ? `로그인 준비 · ${title}` : title;
}

function stepGroup(
  change: StepChange,
  previous: RunPlan,
  plan: RunPlan,
  part: "steps" | "login",
): ChangeGroup {
  const { before, after } = change;
  const old = before === null ? undefined : previous.display[part]?.[before];
  const now = after === null ? undefined : plan.display[part]?.[after];
  const oldValue =
    before === null ? undefined : previous.approval[part]?.[before];
  const nowValue = after === null ? undefined : plan.approval[part]?.[after];
  const title = groupTitle(change, previous, plan, part);
  const lines: ChangeLine[] = [];
  if (change.pathChanged && old && now) {
    lines.push({
      kind: "바뀜",
      subject: "URL 경로",
      text: `${old.path} → ${now.path}`,
    });
  }
  lines.push(
    ...itemLines({
      subject: "행동",
      changes: change.actions,
      before: (old?.actions ?? []).map((item, index) => ({
        text: actionText(item),
        target: targetOf(oldValue?.actions[index]),
      })),
      after: (now?.actions ?? []).map((item, index) => ({
        text: actionText(item),
        target: targetOf(nowValue?.actions[index]),
      })),
    }),
    ...itemLines({
      subject: "기대 결과",
      changes: change.expectations,
      before: (old?.expectations ?? []).map((item, index) => ({
        text: expectationText(item),
        target: targetOf(oldValue?.expectations[index]),
      })),
      after: (now?.expectations ?? []).map((item, index) => ({
        text: expectationText(item),
        target: targetOf(nowValue?.expectations[index]),
      })),
    }),
  );
  return { key: `${part}:${before}:${after}`, title, lines };
}

function valueGroups(changes: ApprovalChanges): ChangeGroup[] {
  const groups: ChangeGroup[] = [];
  const add = (subject: string, before: string, after: string) =>
    groups.push({
      key: subject,
      title: subject,
      // 묶음의 제목이 무엇인지 말하므로 줄에는 적지 않는다.
      lines: [{ kind: "바뀜", subject: "", text: `${before} → ${after}` }],
    });
  if (changes.url) add("검수 주소", changes.url.before, changes.url.after);
  if (changes.accountName) {
    const { before, after } = changes.accountName;
    add("테스트 계정", before ?? "없음", after ?? "없음");
  }
  return groups;
}

/** 지난번에 확인한 것이 없으면 null */
export function changeGroups(
  plan: RunPlan,
  previous: RunPlan | null,
): ChangeGroup[] | null {
  if (!previous) return null;
  const changes = approvalChanges(previous.approval, plan.approval);
  return [
    ...valueGroups(changes),
    ...changes.login.map((item) => stepGroup(item, previous, plan, "login")),
    ...changes.steps.map((item) => stepGroup(item, previous, plan, "steps")),
  ];
}
