import { compareNames } from "../../../shared/lib/names.ts";
import { Field, Select } from "../../../shared/ui";
import type { Id, ProjectContents } from "../../../shared/ui-spec";

const NO_LOGIN = "none";

function loginOptions(project: ProjectContents, current: Id | undefined) {
  const scenarios = [...project.scenarios]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((item) => ({ value: item.id, label: item.name || "이름 없음" }));
  const missing =
    current && !scenarios.some((item) => item.value === current)
      ? [{ value: current, label: "없는 시나리오" }]
      : [];
  return [
    { value: NO_LOGIN, label: "로그인 시나리오 없음" },
    ...missing,
    ...scenarios,
  ];
}

/** 권한이 쓰는 로그인 시나리오 */
export function LoginField({
  project,
  value,
  onChange,
}: {
  project: ProjectContents;
  value: Id | undefined;
  onChange: (id: Id | null) => void;
}) {
  return (
    <Field label="로그인">
      <Select
        label="로그인 시나리오"
        value={value ?? NO_LOGIN}
        options={loginOptions(project, value)}
        onChange={(next) => onChange(next === NO_LOGIN ? null : next)}
      />
    </Field>
  );
}
