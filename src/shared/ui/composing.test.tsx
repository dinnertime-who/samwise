// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CategoryField } from "./category-field";
import { ColorField } from "./color-field";
import { LiveTextField } from "./live-text-field";
import { NumberField } from "./number-field";
import { SearchInput } from "./search-input";
import { TextField } from "./text-field";
import { TextInput } from "./text-input";

afterEach(cleanup);

/** WebKit이 조합을 끝내는 키를 알리는 모양 */
const COMMIT = { keyCode: 229, isComposing: false };

const fields = {
  TextInput: (done: () => void) => (
    <TextInput aria-label="칸" value="" onChange={() => {}} onKeyDown={done} />
  ),
  TextField: (done: () => void) => (
    <TextField label="칸" value="" onCommit={done} />
  ),
  SearchInput: (done: () => void) => (
    <SearchInput label="칸" query="" onChange={() => {}} onClose={done} />
  ),
  CategoryField: (done: () => void) => (
    <CategoryField value="" categories={[]} onCommit={done} />
  ),
  ColorField: (done: () => void) => (
    <ColorField label="칸" value={null} onCommit={done} />
  ),
  NumberField: (done: () => void) => (
    <NumberField label="칸" value={1} onCommit={done} />
  ),
  LiveTextField: (done: () => void) => (
    <LiveTextField label="칸" value="" onType={() => {}} onDone={done} />
  ),
};

test.each(Object.entries(fields))(
  "%s keeps the composing Enter and Esc to itself",
  (_, field) => {
    const done = vi.fn();
    const outside = vi.fn();
    const view = render(
      // biome-ignore lint/a11y/noStaticElementInteractions: 바깥이 키를 받는지 본다
      <div onKeyDown={outside}>{field(done)}</div>,
    );
    // 분류 칸은 '새 분류…'를 고르면 입력칸이 된다.
    const select = view.queryByLabelText("분류");
    if (select) {
      fireEvent.keyDown(select, { key: "ArrowDown" });
      const add = view.getByRole("option", { name: "새 분류…" });
      fireEvent.keyDown(add, { key: "Enter" });
      outside.mockClear();
    }
    const input = view.getByLabelText(/^(칸( 색)?|새 분류 이름)$/);
    fireEvent.change(input, { target: { value: "222222" } });

    const enter = fireEvent.keyDown(input, { key: "Enter", ...COMMIT });
    const esc = fireEvent.keyDown(input, { key: "Escape", ...COMMIT });

    expect([enter, esc]).toEqual([false, false]);
    expect(done).not.toHaveBeenCalled();
    expect(outside).not.toHaveBeenCalled();
  },
);
