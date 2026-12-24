import { useEffect, useRef, useState } from "react";
import { Select } from "./select";
import { TextInput } from "./text-input";

/** 분류 이름과 겹치지 않는 값. 분류에는 줄바꿈을 적을 수 없다. */
const ADD = "\n";

function NewCategory({ onDone }: { onDone: (name: string | null) => void }) {
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // Enter로 끝낸 뒤의 blur가 한 번 더 부르지 않게 한다.
  const done = useRef(false);
  useEffect(() => input.current?.focus(), []);

  const finish = (value: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(value);
  };

  return (
    <TextInput
      ref={input}
      aria-label="새 분류 이름"
      placeholder="새 분류 이름"
      value={name}
      onChange={setName}
      onBlur={() => finish(name.trim() || null)}
      onKeyDown={(event) => {
        if (event.keyCode === 229 || event.nativeEvent.isComposing) return;
        if (event.key === "Enter") {
          event.preventDefault();
          finish(name.trim() || null);
        } else if (event.key === "Escape") {
          event.preventDefault();
          finish(null);
        }
      }}
    />
  );
}

/** 이미 있는 분류에서 고르거나 새로 적는다. */
export function CategoryField({
  value,
  categories,
  onCommit,
}: {
  value: string;
  categories: string[];
  onCommit: (category: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);

  // 입력칸이 없어지면 초점을 고르는 칸으로 돌려놓는다.
  useEffect(() => {
    if (adding || !refocus.current) return;
    refocus.current = false;
    if (document.activeElement === document.body) {
      box.current?.querySelector("select")?.focus();
    }
  }, [adding]);

  const options = [
    ...categories.map((name) => ({ value: name, label: name })),
    { value: "", label: "분류 없음" },
    { value: ADD, label: "새 분류…" },
  ];

  return (
    <div ref={box} className="w-full">
      {adding ? (
        <NewCategory
          onDone={(name) => {
            refocus.current = true;
            setAdding(false);
            if (name !== null && name !== value) onCommit(name);
          }}
        />
      ) : (
        <Select
          label="분류"
          value={value}
          options={options}
          onChange={(next) => {
            if (next === ADD) setAdding(true);
            else onCommit(next);
          }}
        />
      )}
    </div>
  );
}
