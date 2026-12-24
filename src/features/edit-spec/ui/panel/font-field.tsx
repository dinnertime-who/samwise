import { useState } from "react";
import { useWorkspace } from "../../../../entities/workspace";
import { Field, Select, TextField } from "../../../../shared/ui";

/** 글꼴 이름에 쓸 수 있는 글자. 명세 형식과 같다. */
const FAMILY = /^[\p{L}\p{N} _-]+$/u;
const GENERIC = ["sans-serif", "serif", "monospace"];
/** 글꼴 이름에 쓸 수 없는 글자를 넣어 실제 이름과 겹치지 않게 한다. */
const TYPE_NAME = "(직접)";

const PROBLEMS = {
  unreadable: "읽을 수 없습니다",
  symlink: "링크라서 열지 않습니다",
  unsupported: "지원하지 않는 형식입니다",
};

function FontProblems() {
  const { problems, failed } = useWorkspace((state) => state.fonts);
  const lines = [
    ...problems.map(
      ({ fileName, reason }) => `${fileName}: ${PROBLEMS[reason]}`,
    ),
    ...failed.map((fileName) => `${fileName}: 글꼴을 불러오지 못했습니다`),
  ];
  return lines.map((line) => (
    <p key={line} className="mb-1 break-all text-actual text-label">
      fonts/{line}
    </p>
  ));
}

/** 워크스페이스의 글꼴에서 고르거나, 기기에 설치된 글꼴 이름을 직접 적는다. */
export function FontField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const families = useWorkspace((state) => state.fonts.families);
  const [typing, setTyping] = useState(false);
  const [rejected, setRejected] = useState(false);
  const names = [...new Set([...families, ...GENERIC, value])];
  const options = [
    ...names.map((name) => ({ value: name, label: name })),
    { value: TYPE_NAME, label: "직접 적기…" },
  ];
  return (
    <>
      <Field label="글꼴">
        <Select
          label="글꼴"
          value={typing ? TYPE_NAME : value}
          options={options}
          onChange={(next) => {
            setTyping(next === TYPE_NAME);
            if (next !== TYPE_NAME) onChange(next);
          }}
        />
      </Field>
      {typing && (
        <Field label="">
          <TextField
            label="글꼴 이름"
            value={value}
            placeholder="설치된 글꼴 이름"
            autoFocus
            onCommit={(text) => {
              const name = text.trim();
              const ok = FAMILY.test(name);
              setRejected(!ok);
              if (ok) {
                onChange(name);
                setTyping(false);
              }
            }}
          />
        </Field>
      )}
      {typing && rejected && (
        <p role="alert" className="mb-1 text-actual text-label">
          글꼴 이름에는 글자, 숫자, 공백, -, _만 쓸 수 있습니다.
        </p>
      )}
      <FontProblems />
    </>
  );
}
