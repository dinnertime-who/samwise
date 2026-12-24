import type { Session } from "../../../entities/workspace";
import type { OnboardingState } from "../../../shared/api";
import type { Section } from "../../app-shell";

export interface ChecklistItem {
  /** 앱 데이터에 남는 값이라 바꾸지 않는다. */
  id: string;
  label: string;
  note?: string;
  /** 누르면 갈 화면과 그 안에서 초점을 둘 곳 */
  section: Section;
  focus: string;
  /** 저장된 명세에서 해냈는지 읽는다. */
  isDone(session: Session): boolean;
}

function hasComponent(
  session: Session,
  where: (projectId: string | null) => boolean,
): boolean {
  return [...session.documents.values()].some(
    ({ ref }) => ref.kind === "component" && where(ref.projectId),
  );
}

const hasDocument = (session: Session, kind: "page" | "scenario"): boolean =>
  [...session.documents.values()].some(({ ref }) => ref.kind === kind);

export const ITEMS: ChecklistItem[] = [
  {
    id: "component",
    label: "컴포넌트 만들기",
    section: "components",
    focus: '[aria-label="새 컴포넌트"]',
    isDone: (session) => hasComponent(session, () => true),
  },
  {
    id: "share",
    label: "워크스페이스로 옮기기",
    note: "모든 프로젝트가 함께 씁니다",
    section: "components",
    focus: '[data-tour="list"] [role="treeitem"][tabindex="0"]',
    isDone: (session) =>
      hasComponent(session, (projectId) => projectId === null),
  },
  {
    id: "page",
    label: "페이지 만들기",
    section: "pages",
    focus: '[aria-label="새 페이지"]',
    isDone: (session) => hasDocument(session, "page"),
  },
  {
    id: "scenario",
    label: "시나리오 만들기",
    section: "pages",
    focus: '[aria-label="새 시나리오"]',
    isDone: (session) => hasDocument(session, "scenario"),
  },
  {
    id: "play",
    label: "시나리오 재생하기",
    note: "시나리오를 고르면 '재생'이 나옵니다",
    section: "pages",
    focus: '[data-tour="panel"] [data-roving-key][tabindex="0"]',
    // 명세로는 알 수 없어 재생 화면이 `recordPlayed`로 적는다.
    isDone: () => false,
  },
  {
    id: "inspect",
    label: "검수하기",
    note: "시나리오를 고르면 '검수 시작'이 나옵니다",
    section: "pages",
    focus: '[data-tour="panel"] [data-roving-key][tabindex="0"]',
    // 명세로는 알 수 없어 검수가 끝날 때 `recordInspected`로 적는다.
    isDone: () => false,
  },
];

/** 한 번 해낸 것은 만든 것을 지워도 남는다. */
export function newlyDone(
  items: ChecklistItem[],
  done: string[],
  session: Session,
): string[] {
  return items
    .filter((item) => !done.includes(item.id) && item.isDone(session))
    .map((item) => item.id);
}

/** 여정을 마친 뒤, 닫지 않았고 남은 항목이 있을 때 보인다. */
export function checklistShown(
  items: ChecklistItem[],
  { tour, checklist, done }: OnboardingState,
  reopened: boolean,
): boolean {
  if (tour === "new" || checklist === "hidden") return false;
  return reopened || items.some((item) => !done.includes(item.id));
}
