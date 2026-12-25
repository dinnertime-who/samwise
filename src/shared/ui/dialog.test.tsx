// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Dialog } from "./dialog";
import { TextInput } from "./text-input";

afterEach(cleanup);

function open() {
  const onClose = vi.fn();
  render(
    <Dialog open title="설정" onClose={onClose}>
      <TextInput aria-label="이름" value="" onChange={() => {}} />
    </Dialog>,
  );
  return onClose;
}

test("Esc를 누르면 닫는다", () => {
  const onClose = open();
  fireEvent.keyDown(screen.getByLabelText("이름"), { key: "Escape" });
  expect(onClose).toHaveBeenCalledOnce();
});

test("한글 조합을 끝내는 Esc로는 닫지 않는다", () => {
  const onClose = open();
  // WebKit이 조합을 끝내는 키를 알리는 모양
  const commit = { key: "Escape", keyCode: 229, isComposing: false };
  fireEvent.keyDown(screen.getByLabelText("이름"), commit);
  fireEvent.keyDown(screen.getByRole("button", { name: "취소" }), commit);
  expect(onClose).not.toHaveBeenCalled();
});
