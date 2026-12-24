import { Field, LiveTextField, Segmented } from "../../../../shared/ui";
import type { OverrideField } from "../../../../shared/ui-spec";

export const CONTENT_LABEL: Record<OverrideField, string> = {
  text: "글자",
  label: "라벨",
  placeholder: "안내 글자",
  inputType: "종류",
};

export const INPUT_TYPES = [
  { value: "text", label: "글자" },
  { value: "email", label: "이메일" },
  { value: "password", label: "비밀번호" },
] as const;

export type InputType = (typeof INPUT_TYPES)[number]["value"];

/** 글자, 라벨, 안내 글자, 종류. 글자는 치는 대로 알린다. */
export function ContentField({
  field,
  value,
  changed,
  onChange,
  onDone,
}: {
  field: OverrideField;
  value: string;
  changed?: boolean;
  onChange: (value: string) => void;
  onDone: () => void;
}) {
  const label = CONTENT_LABEL[field];
  return (
    <Field label={label} changed={changed}>
      {field === "inputType" ? (
        <Segmented
          label={label}
          value={value as InputType}
          options={INPUT_TYPES}
          onChange={(next) => {
            onChange(next);
            onDone();
          }}
        />
      ) : (
        <LiveTextField
          label={label}
          value={value}
          onType={onChange}
          onDone={onDone}
        />
      )}
    </Field>
  );
}
