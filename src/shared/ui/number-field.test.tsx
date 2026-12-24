// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NumberField } from "./number-field";

afterEach(cleanup);

function Harness({ onCommit }: { onCommit: (value: number) => void }) {
  const [value, setValue] = useState(44);
  return (
    <NumberField
      label="높이"
      value={value}
      min={0}
      onCommit={(next) => {
        onCommit(next);
        setValue(next);
      }}
    />
  );
}

function setup() {
  const onCommit = vi.fn();
  render(<Harness onCommit={onCommit} />);
  const input = screen.getByRole<HTMLInputElement>("textbox", { name: "높이" });
  const type = (text: string) =>
    fireEvent.change(input, { target: { value: text } });
  const press = (key: string, shiftKey = false) =>
    fireEvent.keyDown(input, { key, shiftKey });
  return { input, onCommit, type, press };
}

describe("NumberField", () => {
  it("입력 중에는 확정하지 않고, Enter 뒤의 blur 까지 한 번만 확정한다", () => {
    const { input, onCommit, type, press } = setup();
    type("52");
    expect(onCommit).not.toHaveBeenCalled();
    press("Enter");
    fireEvent.blur(input);
    expect(onCommit.mock.calls).toEqual([[52]]);
  });

  it("Esc 는 되돌리고 그 뒤의 blur 는 아무것도 확정하지 않는다", () => {
    const { input, onCommit, type, press } = setup();
    type("52");
    press("Escape");
    fireEvent.blur(input);
    expect(input.value).toBe("44");
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("고치던 글자가 있을 때만 Esc 를 가로챈다", () => {
    const { type, press } = setup();
    // fireEvent 는 preventDefault 가 불리면 false 를 돌려준다.
    expect(press("Escape")).toBe(true);
    type("5");
    expect(press("Escape")).toBe(false);
  });

  it("화살표로 바꾼 값은 초점이 나갈 때 확정한다", () => {
    const { input, onCommit, press } = setup();
    press("ArrowUp");
    press("ArrowUp", true);
    expect(input.value).toBe("55");
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onCommit.mock.calls).toEqual([[55]]);
  });

  it("숫자가 아닌 글자는 원래 값으로 돌아간다", () => {
    const { input, onCommit, type } = setup();
    type("12px");
    fireEvent.blur(input);
    expect(input.value).toBe("44");
    expect(onCommit).not.toHaveBeenCalled();
  });
});
