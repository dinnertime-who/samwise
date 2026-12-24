import { type ReactNode, useRef, useState } from "react";
import {
  brokenFiles,
  createScenarioFile,
  DeleteDocumentDialog,
  trashScenario,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import { compareNames } from "../../../shared/lib/names.ts";
import { problemText } from "../../../shared/lib/scenario-text.ts";
import { useRovingFocus } from "../../../shared/lib/use-roving-focus";
import {
  BlockedList,
  Button,
  EmptyState,
  Icon,
  IconButton,
  MenuButton,
  PanelHeader,
  SearchInput,
  Truncate,
} from "../../../shared/ui";
import {
  findRunProblems,
  type Id,
  type ProjectContents,
  type ScenarioDocument,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import { addressLine, arrangeScenarios } from "../model/list";
import { newScenario } from "../model/new-scenario";

/** 막힌 이유를 이만큼까지 적는다. */
const SHOWN_PROBLEMS = 3;

let creating = false;

/** 시작 페이지를 고르면 시나리오를 만든다. */
function CreateMenu({
  project,
  primary,
  onCreated,
}: {
  project: ProjectContents;
  primary: boolean;
  onCreated: (id: Id) => void;
}) {
  const create = async (pageId: Id) => {
    if (creating) return;
    creating = true;
    try {
      const document = newScenario(
        project.scenarios.map((item) => item.name),
        pageId,
      );
      if (await createScenarioFile(document)) onCreated(document.id);
    } finally {
      creating = false;
    }
  };
  const items = [...project.pages]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((page) => ({
      id: page.id,
      label: page.name || "이름 없음",
      icon: "page" as const,
      onSelect: () => create(page.id),
    }));
  return (
    <MenuButton
      label="새 시나리오"
      trigger={primary ? "primary" : "icon"}
      sections={[{ id: "pages", title: "시작 페이지", items }]}
    >
      {primary ? "시작 페이지 고르기" : <Icon name="plus" />}
    </MenuButton>
  );
}

/** 고른 시나리오의 주소, 막힌 이유와 버튼 */
function Picked({
  contents,
  project,
  scenario,
  actions,
  onDelete,
}: {
  contents: WorkspaceContents;
  project: ProjectContents;
  scenario: ScenarioDocument;
  actions: ReactNode;
  onDelete: () => void;
}) {
  const problems = findRunProblems(contents, {
    projectId: project.id,
    scenarioId: scenario.id,
  });
  const more = problems.length - SHOWN_PROBLEMS;
  return (
    <div className="px-3 pb-2.5">
      <p className="break-all text-muted-foreground text-xs">
        {addressLine(project, scenario)}
      </p>
      {problems.length > 0 && (
        <ul
          aria-label="재생과 검수를 막는 이유"
          className="mt-1.5 text-xs text-foreground"
        >
          {problems.slice(0, SHOWN_PROBLEMS).map((problem) => {
            const text = problemText(problem, scenario, project);
            return (
              <li
                key={`${text}${JSON.stringify(problem)}`}
                className="flex gap-1"
              >
                <Icon name="warning" size={14} className="mt-0.5" />
                <span className="min-w-0 break-keep">{text}</span>
              </li>
            );
          })}
          {more > 0 && <li className="text-muted-foreground">외 {more}개</li>}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {actions}
        <Button variant="text" className="ml-auto" onClick={onDelete}>
          지우기
        </Button>
      </div>
    </div>
  );
}

/** 지금 프로젝트의 시나리오를 시작 페이지별로 보여주는 오른쪽 패널 */
export function ScenarioList({
  selectedId,
  onSelect,
  onOpen,
  actions,
  mark,
  note,
}: {
  selectedId: Id | null;
  onSelect: (id: Id | null) => void;
  /** 시나리오 화면을 연다. */
  onOpen: (id: Id) => void;
  /** 고른 시나리오의 '편집' 옆에 놓는 버튼 */
  actions?: (scenarioId: Id) => ReactNode;
  /** 줄마다 이름의 오른쪽에 놓는 것 */
  mark?: (scenarioId: Id, picked: boolean) => ReactNode;
  /** 줄마다 요약 아래에 놓는 것 */
  note?: (scenarioId: Id, picked: boolean) => ReactNode;
}) {
  const view = useWorkspace((state) => state.view);
  const contents = useWorkspace(workspaceContents);
  const lock = useWorkspace((state) => state.lock);
  /** null이면 찾기 칸을 닫았다. */
  const [query, setQuery] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Id | null>(null);
  const searchButton = useRef<HTMLButtonElement>(null);

  const session = view.phase === "open" ? view.session : null;
  const project = contents?.projects.find(
    (item) => item.id === session?.projectId,
  );
  const groups = project ? arrangeScenarios(project, query ?? "") : [];
  const keys = groups.flatMap((group) => group.items.map((item) => item.id));
  const { containerProps, itemProps } = useRovingFocus({
    keys,
    preferred: selectedId ?? undefined,
    axis: "vertical",
  });

  if (!session || !contents || !project) return null;

  const blocked = brokenFiles(session)
    .filter(
      ({ file }) =>
        file.kind === "scenario" && file.projectId === session.projectId,
    )
    .map(({ file, where, why }) => ({
      key: where,
      name: file.id ? `${file.id}.json` : where,
      reason: why,
    }));
  const doomed = project.scenarios.find((item) => item.id === deleting);
  const refOf = (id: Id) => ({
    kind: "scenario" as const,
    projectId: project.id,
    id,
  });

  return (
    <div className="flex min-h-full flex-col">
      <PanelHeader
        title="시나리오"
        actions={
          <>
            <IconButton
              ref={searchButton}
              icon="search"
              label="찾기"
              aria-expanded={query !== null}
              onClick={() => setQuery(query === null ? "" : null)}
            />
            {project.pages.length > 0 ? (
              <CreateMenu
                project={project}
                primary={false}
                onCreated={onOpen}
              />
            ) : (
              <IconButton
                icon="plus"
                label="새 시나리오"
                disabledReason="페이지를 먼저 만들어 주세요"
              />
            )}
          </>
        }
      />
      {query !== null && (
        <SearchInput
          label="시나리오 찾기"
          query={query}
          onChange={setQuery}
          onClose={() => {
            setQuery(null);
            searchButton.current?.focus();
          }}
        />
      )}
      {query === null && project.scenarios.length === 0 && (
        <EmptyState
          description={
            project.pages.length > 0
              ? "아직 시나리오가 없습니다."
              : "페이지를 만들면 시나리오를 만들 수 있습니다."
          }
          action={
            project.pages.length > 0 && (
              <CreateMenu project={project} primary onCreated={onOpen} />
            )
          }
        />
      )}
      {query !== null && groups.length === 0 && blocked.length === 0 && (
        <EmptyState
          description="맞는 항목 없음"
          action={
            <Button onClick={() => setQuery(null)}>검색어와 필터 지우기</Button>
          }
        />
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: 안의 항목에서 올라온 입력을 본다 */}
      <div
        {...containerProps}
        className="pb-2"
        onKeyDown={(event) => {
          const id = (event.target as Element).getAttribute("data-roving-key");
          if (id && (event.key === "Delete" || event.key === "Backspace")) {
            event.preventDefault();
            setDeleting(id);
          } else if (event.key === "Escape" && selectedId) {
            event.preventDefault();
            onSelect(null);
          } else {
            containerProps.onKeyDown(event);
          }
        }}
      >
        {groups.map((group) => (
          <section key={group.id} aria-label={group.title}>
            <h3 className="truncate px-4 pt-3 pb-1 text-xs text-muted-foreground">
              {group.title}
            </h3>
            {group.items.map((item) => {
              const picked = item.id === selectedId;
              const scenario = picked
                ? project.scenarios.find((other) => other.id === item.id)
                : undefined;
              return (
                <div
                  key={item.id}
                  className={`mx-1.5 rounded-xl ${picked ? "bg-pick" : ""}`}
                >
                  <button
                    {...itemProps(item.id)}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => onSelect(picked ? null : item.id)}
                    onDoubleClick={() => onOpen(item.id)}
                    className="block w-full rounded-xl px-3 py-2 text-left"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex min-w-0 flex-1 font-semibold">
                        <Truncate text={item.name} />
                      </span>
                      {mark?.(item.id, picked)}
                    </span>
                    <span className="block text-muted-foreground text-xs">
                      {item.summary}
                    </span>
                    {note?.(item.id, picked)}
                  </button>
                  {scenario && (
                    <Picked
                      contents={contents}
                      project={project}
                      scenario={scenario}
                      onDelete={() => setDeleting(item.id)}
                      actions={
                        <>
                          <Button onClick={() => onOpen(item.id)}>편집</Button>
                          {actions?.(item.id)}
                        </>
                      }
                    />
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </div>
      <BlockedList label="열 수 없는 시나리오" items={blocked} />
      {doomed && (
        <DeleteDocumentDialog
          target={refOf(doomed.id)}
          name={doomed.name || "이름 없음"}
          noun="시나리오"
          blocked={lock?.deleting}
          session={session}
          contents={contents}
          onDelete={() => {
            if (selectedId === doomed.id) onSelect(null);
            trashScenario(refOf(doomed.id));
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
