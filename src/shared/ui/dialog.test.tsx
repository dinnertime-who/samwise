// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Dialog } from "./dialog";
import { Select } from "./select";
import { TextField } from "./text-field";

afterEach(cleanup);

function open() {
  const onClose = vi.fn();
  render(
    <Dialog open title="설정" onClose={onClose}>
      <TextField label="이름" value="처음" onCommit={() => {}} />
      <Select
        label="종류"
        value="a"
        options={[
          { value: "a", label: "가" },
          { value: "b", label: "나" },
        ]}
        onChange={() => {}}
      />
    </Dialog>,
  );
  return onClose;
}

test("Esc undoes the edited text first and closes the dialog next", () => {
  const onClose = open();
  const input = screen.getByLabelText<HTMLInputElement>("이름");
  input.focus();
  fireEvent.change(input, { target: { value: "고침" } });

  fireEvent.keyDown(input, { key: "Escape" });
  expect(input.value).toBe("처음");
  expect(onClose).not.toHaveBeenCalled();

  fireEvent.keyDown(input, { key: "Escape" });
  expect(onClose).toHaveBeenCalledOnce();
});

test("Esc that ends Hangul composition keeps the dialog open", () => {
  const onClose = open();
  fireEvent.keyDown(screen.getByRole("button", { name: "취소" }), {
    key: "Escape",
    keyCode: 229,
  });
  expect(onClose).not.toHaveBeenCalled();
});

test("Esc in an open list closes the list only", () => {
  const onClose = open();
  fireEvent.keyDown(screen.getByLabelText("종류"), { key: "ArrowDown" });
  fireEvent.keyDown(screen.getByRole("option", { name: "나" }), {
    key: "Escape",
  });
  expect(screen.queryByRole("option")).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

test("pressing outside keeps the dialog open and the focus inside", () => {
  const onClose = open();
  const overlay = document.querySelector("[data-slot=dialog-overlay]");
  if (!overlay) throw new Error("막이 없습니다");
  fireEvent.pointerDown(overlay);
  // 기본 동작을 막지 않으면 브라우저가 초점을 창 밖으로 옮긴다.
  expect(fireEvent.mouseDown(overlay)).toBe(false);
  fireEvent.click(overlay);
  expect(onClose).not.toHaveBeenCalled();
});
