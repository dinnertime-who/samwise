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
      className="absolute right-4 bottom-4 z-5 w-60 select-none rounded-box border border-line bg-panel py-1.5"
    >
      <div className="flex items-center justify-between pr-1.5 pl-3">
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
                className="flex min-h-7 w-full gap-2 px-3 py-1 text-left hover:bg-hit focus-visible:-outline-offset-2"
              >
                <span className="flex h-4.75 w-3.5 shrink-0 items-center">
                  {done ? (
                    <Icon name="check" size={14} className="text-sub" />
                  ) : (
                    <span className="size-3 rounded-full border border-field" />
                  )}
                </span>
                <span className={done ? "text-sub" : undefined}>
                  {item.label}
                  {done && <span className="sr-only">, 함</span>}
                  {item.note && (
                    <span className="block text-label text-sub">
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
