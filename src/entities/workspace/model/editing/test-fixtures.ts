import type { AppError, SpecRef } from "../../../../shared/api/index.ts";
import {
  type ComponentDocument,
  CURRENT_FORMAT_VERSION,
  createComponent,
  serializeDocument,
} from "../../../../shared/ui-spec/index.ts";
import { createEditor, type Editor } from "./create-editor.ts";

const template: ComponentDocument = {
  ...createComponent({ name: "처음", category: "", type: "Text" }),
  id: "a",
};

export const REF: SpecRef = { kind: "component", projectId: "p", id: "a" };
export const OTHER_REF: SpecRef = {
  kind: "component",
  projectId: "p",
  id: "b",
};

/** 이름만 다른 문서. 이름이 곧 내용이다. */
export function doc(name: string, id = "a"): ComponentDocument {
  return { ...template, id, name };
}

export function textOf(name: string, id = "a"): string {
  return serializeDocument(doc(name, id));
}

export function hashOf(text: string): string {
  return `hash:${text}`;
}

function appError(code: AppError["code"], hash?: string): AppError {
  return { code, message: code, ...(hash !== undefined && { hash }) };
}

function header(text: string): { formatVersion: number } | null {
  try {
    const value = JSON.parse(text);
    return typeof value?.id === "string" ? value : null;
  } catch {
    return null;
  }
}

function isNewer(text: string): boolean {
  return (header(text)?.formatVersion ?? 0) > CURRENT_FORMAT_VERSION;
}

/** Rust처럼 해시를 확인하고 쓰는 디스크. */
export class FakeDisk {
  readonly files = new Map<string, string>();
  onAppWrite: (ref: SpecRef, expected: string | null) => void = () => {};

  private key(ref: SpecRef): string {
    return "id" in ref ? ref.id : ref.kind;
  }

  text(ref: SpecRef = REF): string | undefined {
    return this.files.get(this.key(ref));
  }

  put(text: string, ref: SpecRef = REF): void {
    this.files.set(this.key(ref), text);
  }

  remove(ref: SpecRef = REF): void {
    this.files.delete(this.key(ref));
  }

  save(ref: SpecRef, text: string, expected: string | null) {
    const current = this.text(ref);
    if (current === undefined) {
      if (expected !== null) throw appError("fileMissing");
    } else {
      if (isNewer(current)) throw appError("newerFormat");
      if (expected === null) throw appError("fileExists");
      if (expected !== hashOf(current)) {
        throw appError("fileChanged", hashOf(current));
      }
    }
    this.onAppWrite(ref, expected);
    this.put(text, ref);
    return { hash: hashOf(text), modifiedAt: 1 };
  }

  read(ref: SpecRef) {
    const text = this.text(ref);
    if (text === undefined) throw appError("fileMissing");
    if (isNewer(text)) throw appError("newerFormat");
    if (!header(text)) {
      throw {
        ...appError("fileInvalid", hashOf(text)),
        reason: "invalidJson",
      };
    }
    return { ref, hash: hashOf(text), modifiedAt: 1, text };
  }
}

/** 디스크에 닿는 때(`commit`)와 답이 오는 때(`respond`)를 손으로 정한다. */
export interface Request {
  kind: "save" | "read";
  expectedHash?: string | null;
  committed: boolean;
  commit(): void;
  respond(): void;
  fail(error: unknown): void;
}

export class FakeIo {
  readonly requests: Request[] = [];
  readonly saves: { text: string; expectedHash: string | null }[] = [];

  add<T>(
    kind: Request["kind"],
    run: () => T,
    expectedHash?: string | null,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      let settle = () => {};
      const request: Request = {
        kind,
        expectedHash,
        committed: false,
        commit: () => {
          request.committed = true;
          try {
            const value = run();
            settle = () => resolve(value);
          } catch (error) {
            settle = () => reject(error);
          }
        },
        respond: () => {
          if (!request.committed) request.commit();
          this.drop(request);
          settle();
        },
        fail: (error) => {
          this.drop(request);
          reject(error);
        },
      };
      this.requests.push(request);
    });
  }

  private drop(request: Request): void {
    this.requests.splice(this.requests.indexOf(request), 1);
  }
}

export class FakeClock {
  private now = 0;
  private timers: { at: number; run: () => void }[] = [];

  get idle(): boolean {
    return this.timers.length === 0;
  }

  schedule(ms: number, run: () => void): () => void {
    const timer = { at: this.now + ms, run };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((other) => other !== timer);
    };
  }

  advance(ms: number): void {
    this.now += ms;
    const due = this.timers.filter((timer) => timer.at <= this.now);
    this.timers = this.timers.filter((timer) => timer.at > this.now);
    for (const timer of due) timer.run();
  }
}

/** 답이 온 뒤에 이어지는 일을 끝낸다. 타이머를 쓰지 않아 빠르다. */
export async function drain(): Promise<void> {
  for (let tick = 0; tick < 20; tick += 1) await null;
}

export function setup() {
  const disk = new FakeDisk();
  const io = new FakeIo();
  const clock = new FakeClock();
  const editor = createEditor({
    save: (ref, text, expectedHash) => {
      io.saves.push({ text, expectedHash });
      return io.add(
        "save",
        () => disk.save(ref, text, expectedHash),
        expectedHash,
      );
    },
    read: (ref) => io.add("read", () => disk.read(ref)),
    schedule: (ms, run) => clock.schedule(ms, run),
  });
  return { disk, io, clock, editor, ...controls(editor, disk, io, clock) };
}

function controls(
  editor: Editor,
  disk: FakeDisk,
  io: FakeIo,
  clock: FakeClock,
) {
  /** 걸린 요청이 없어질 때까지 차례로 끝낸다. */
  async function settle(): Promise<void> {
    await drain();
    while (io.requests.length > 0) {
      io.requests[0].respond();
      await drain();
    }
  }
  return {
    settle,
    /** 디스크에 `name`을 두고 연다. */
    open(name = "처음", ref: SpecRef = REF) {
      const id = "id" in ref ? ref.id : "a";
      disk.put(textOf(name, id), ref);
      const hash = hashOf(textOf(name, id));
      editor.open({ ref, hash, modifiedAt: 0, document: doc(name, id) });
    },
    type(name: string, coalesceKey?: string) {
      editor.edit(doc(name), { coalesceKey });
    },
    async autosave() {
      clock.advance(500);
      await settle();
    },
    notify(ref: SpecRef = REF) {
      editor.notifyOutside({
        changed: [ref],
        removed: [],
        needsReload: false,
        workspaceMissing: false,
        fontsChanged: false,
      });
    },
    name(): string | undefined {
      const state = editor.getState();
      return state.phase === "editing" ? state.draft.document.name : undefined;
    },
    status(): string {
      const state = editor.getState();
      return state.phase === "editing" ? state.save.type : "closed";
    },
  };
}
