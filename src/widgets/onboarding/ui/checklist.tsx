import { useEffect } from "react";
import { useStore } from "zustand";
import { useWorkspace } from "../../../entities/workspace";
import { Icon, IconButton } from "../../../shared/ui";
import type { Section } from "../../app-shell";
import {
  type ChecklistItem,
  checklistShown,
  ITEMS,
  newlyDone,
} from "../model/items";
import {
  closeChecklist,
  loadOnboarding,
  onboardingStore,
  recordDone,
} from "../model/store";

/** '처음 해 보기'. 작업 영역의 오른쪽 아래에 떠 있다. */
export function Checklist({ onGo }: { onGo: (section: Section) => void }) {
  const session = useWorkspace((state) =>
    state.view.phase === "open" ? state.view.session : null,
  );
  const saved = useStore(onboardingStore, (state) => state.saved);
  const reopened = useStore(onboardingStore, (state) => state.reopened);

  useEffect(loadOnboarding, []);
  useEffect(() => {
    if (saved && session) recordDone(newlyDone(ITEMS, saved.done, session));
  }, [saved, session]);

  if (!saved || !checklistShown(ITEMS, saved, reopened)) return null;

  const go = ({ section, focus }: ChecklistItem) => {
    onGo(section);
    // 화면을 바꾼 뒤에 초점을 둘 곳이 생긴다.
    setTimeout(() => document.querySelector<HTMLElement>(focus)?.focus());
  };

  return (
    <section
      aria-label="처음 해 보기"
      className="absolute right-4 bottom-20 z-5 w-66 select-none break-keep rounded-xl border border-border bg-background p-1.5 shadow-lg"
    >
      <div className="flex items-center justify-between pb-0.5 pl-2.5">
        <h2 className="font-semibold">처음 해 보기</h2>
        <IconButton
          icon="close"
          label="처음 해 보기 닫기"
          onClick={closeChecklist}
        />
      </div>
      <ul>
        {ITEMS.map((item) => {
          const done = saved.done.includes(item.id);
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => go(item)}
                className="flex min-h-7 w-full gap-2.5 rounded-md px-2.5 py-1.25 text-left hover:bg-accent focus-visible:-outline-offset-2"
              >
                <span className="grid h-4.75 w-4 shrink-0 place-items-center">
                  {done ? (
                    <span className="grid size-4 place-items-center rounded-full bg-accent text-muted-foreground">
                      <Icon name="check" size={12} />
                    </span>
                  ) : (
                    <span className="size-4 rounded-full border border-mark" />
                  )}
                </span>
                <span className={done ? "text-muted-foreground" : undefined}>
                  {item.label}
                  {done && <span className="sr-only">, 함</span>}
                  {item.note && !done && (
                    <span className="block text-xs text-muted-foreground">
                      {item.note}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
