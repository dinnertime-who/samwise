import { useState } from "react";
import {
  knownPassword,
  passwordText,
  useWorkspace,
} from "../../../entities/workspace";
import { shortAddress } from "../../../shared/lib/address-text.ts";
import {
  AddressField,
  Button,
  Checkbox,
  Field,
  MenuButton,
  PanelHeader,
  PanelSection,
  Segmented,
  Select,
  TextField,
  Truncate,
} from "../../../shared/ui";
import {
  type Id,
  type RoleDocument,
  resolveInspectionUrl,
  type Viewport,
} from "../../../shared/ui-spec";
import { setRole, setScenarioUrl } from "../model/operations";
import { ProblemList, type Reach } from "./problem-list";
import type { Scenario } from "./use-scenario";

const SIZES: Viewport[] = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
];

const sizeKey = ({ width, height }: Viewport) => `${width}x${height}`;

function sizeOptions(current: Viewport) {
  const sizes = SIZES.some((size) => sizeKey(size) === sizeKey(current))
    ? SIZES
    : [current, ...SIZES];
  return sizes.map((size) => ({
    value: sizeKey(size),
    label: `${size.width} × ${size.height}`,
  }));
}

function loginReason(role: RoleDocument | undefined): string | undefined {
  if (!role) return "권한을 먼저 골라 주세요";
  return role.loginScenarioId
    ? undefined
    : "이 권한에 로그인 시나리오가 없습니다";
}

/** 고른 권한을 쓰는 곳과 비밀번호 상태. 보안 저장소는 권한 창을 열 때만 묻는다. */
function RoleNote({ source, role }: { source: Scenario; role: RoleDocument }) {
  const { project, scenario } = source;
  const status = useWorkspace((state) =>
    knownPassword(state, project.id, role.id),
  );
  const address = resolveInspectionUrl(project, scenario)?.url ?? null;
  const using = project.scenarios.filter(
    (item) => item.roleId === role.id,
  ).length;
  let password = "비밀번호: '권한 고치기'에서 확인합니다";
  if (status) {
    const { summary } = passwordText(status, address);
    password = status.state === "missing" ? summary : `비밀번호: ${summary}`;
  }
  return (
    <p className="mb-2 pl-21 text-xs text-muted-foreground">
      <span className="block">이 권한을 쓰는 시나리오 {using}개</span>
      <span className="block">{password}</span>
    </p>
  );
}

type EditRole = (roleId: Id | null) => void;

function RoleField({
  source,
  onEditRole,
}: {
  source: Scenario;
  onEditRole: EditRole;
}) {
  const { project, scenario, change } = source;
  const role = project.roles.find((item) => item.id === scenario.roleId);
  const none = {
    id: "none",
    label: "권한 없음",
    checked: !scenario.roleId,
    onSelect: () => change(setRole(scenario, null)),
  };
  const items = project.roles.map((item) => ({
    id: item.id,
    label: item.name || "이름 없음",
    checked: item.id === scenario.roleId,
    onSelect: () => change(setRole(scenario, item)),
  }));
  let shown = "권한 없음";
  if (role) shown = role.name || "이름 없음";
  else if (scenario.roleId) shown = "없는 권한";
  const manage = [
    {
      id: "role:new",
      label: "새 권한",
      icon: "plus" as const,
      onSelect: () => onEditRole(null),
    },
    {
      id: "role:edit",
      label: "권한 고치기",
      disabledReason: role ? undefined : "고칠 권한을 먼저 골라 주세요",
      onSelect: () => role && onEditRole(role.id),
    },
  ];
  // 어느 시나리오도 고르지 않은 권한은 여기서만 열 수 있다.
  const unused = project.roles
    .filter(
      (item) => !project.scenarios.some((other) => other.roleId === item.id),
    )
    .map((item) => ({
      id: `role:edit:${item.id}`,
      label: `'${item.name || "이름 없음"}' 고치기`,
      onSelect: () => onEditRole(item.id),
    }));
  const sections = [
    { id: "roles", items: [none, ...items] },
    { id: "manage", items: manage },
    ...(unused.length > 0
      ? [{ id: "unused", title: "쓰는 시나리오가 없는 권한", items: unused }]
      : []),
  ];
  return (
    <>
      <Field label="권한">
        <MenuButton label="권한" trigger="field" sections={sections}>
          <Truncate text={shown} />
        </MenuButton>
      </Field>
      {role && <RoleNote source={source} role={role} />}
    </>
  );
}

function AddressSection({
  source,
  onOpenProject,
}: {
  source: Scenario;
  onOpenProject: () => void;
}) {
  const { project, scenario, change } = source;
  const own = scenario.inspectionUrl;
  /** '직접 정하기'를 골랐지만 아직 주소를 적지 않았다. */
  const [chosen, setChosen] = useState(false);
  const custom = own !== undefined || chosen;
  const projectUrl = project.inspectionUrl;
  return (
    <PanelSection title="검수 주소">
      <Segmented
        label="검수 주소"
        value={custom ? "custom" : "project"}
        options={[
          { value: "project", label: "프로젝트 주소" },
          { value: "custom", label: "직접 정하기" },
        ]}
        onChange={(value) => {
          setChosen(value === "custom");
          if (value === "project") {
            change(setScenarioUrl(scenario, undefined));
          }
        }}
      />
      {custom && (
        <div className="mt-2">
          <AddressField
            label="이 시나리오의 검수 주소"
            value={own ?? ""}
            onCommit={(url) => change(setScenarioUrl(scenario, url))}
          />
        </div>
      )}
      <p className="mt-1 break-all text-xs text-muted-foreground">
        {projectUrl
          ? `프로젝트 주소는 ${shortAddress(projectUrl)}입니다.`
          : "프로젝트 주소가 없습니다."}
        {custom && own === undefined && " 비워 두면 프로젝트 주소를 씁니다."}
      </p>
      <Button variant="text" onClick={onOpenProject}>
        {projectUrl ? "프로젝트 주소 고치기" : "프로젝트 주소 정하기"}
      </Button>
    </PanelSection>
  );
}

/** 아무것도 선택하지 않았을 때의 시나리오 설정 */
export function SettingsPanel({
  source,
  onEditRole,
  onOpenProject,
  ...reach
}: Reach & {
  source: Scenario;
  onEditRole: EditRole;
  onOpenProject: () => void;
}) {
  const { project, scenario, problems, change } = source;
  const role = project.roles.find((item) => item.id === scenario.roleId);
  return (
    <>
      <PanelHeader title="시나리오 설정" />
      <PanelSection>
        <Field label="이름">
          <TextField
            label="이름"
            value={scenario.name}
            onCommit={(value) => {
              const name = value.trim();
              if (name) change({ ...scenario, name });
            }}
          />
        </Field>
        <RoleField source={source} onEditRole={onEditRole} />
        <Field label="화면 크기">
          <Select
            label="화면 크기"
            value={sizeKey(scenario.viewport)}
            options={sizeOptions(scenario.viewport)}
            onChange={(key) => {
              const [width = 0, height = 0] = key.split("x").map(Number);
              change({ ...scenario, viewport: { width, height } });
            }}
          />
        </Field>
        <div className="pl-21">
          <Checkbox
            label="로그인한 상태로 시작"
            checked={scenario.startLoggedIn}
            disabledReason={
              scenario.startLoggedIn ? undefined : loginReason(role)
            }
            onChange={(startLoggedIn) => change({ ...scenario, startLoggedIn })}
          />
        </div>
      </PanelSection>
      <AddressSection source={source} onOpenProject={onOpenProject} />
      <ProblemList source={source} problems={problems} reach={reach} />
    </>
  );
}
