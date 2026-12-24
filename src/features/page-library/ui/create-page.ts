import { createPageFile } from "../../../entities/workspace";
import {
  DEFAULT_VIEWPORT,
  type Id,
  type PageDocument,
  type Position,
  type Viewport,
} from "../../../shared/ui-spec";
import { newPage } from "../model/new-page";

export interface PageCreation {
  /** 새 페이지를 놓을 자리. 캔버스가 정한다. */
  place(size: Viewport): Position;
  onCreated(id: Id): void;
}

let creating = false;

/** 만드는 중에 다시 눌러도 하나만 만든다. */
export async function createNewPage(
  pages: readonly PageDocument[],
  { place, onCreated }: PageCreation,
): Promise<void> {
  if (creating) return;
  creating = true;
  try {
    const page = newPage(
      pages.map((item) => item.name),
      place(DEFAULT_VIEWPORT),
    );
    if (await createPageFile(page)) onCreated(page.id);
  } finally {
    creating = false;
  }
}
