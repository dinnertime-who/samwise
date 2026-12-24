// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SizeField } from "./size-field";

afterEach(cleanup);

test.each([
  // 내리면 '내용'에 딱 맞던 글자의 줄이 바뀐다.
  [56.28, 57],
  [320, 320],
  // 52%로 보이는 화면에서 잰 320
  [320.0000004, 320],
])("a %s px wide element becomes fixed at %s px", (measured, fixed) => {
  const onChange = vi.fn();
  const view = render(
    <SizeField
      label="너비"
      value={{ mode: "hug" }}
      measured={() => measured}
      onChange={onChange}
    />,
  );

  fireEvent.click(view.getByRole("radio", { name: "고정" }));

  expect(onChange).toHaveBeenCalledWith({ mode: "fixed", value: fixed });
});
