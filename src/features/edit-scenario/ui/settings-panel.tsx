import { useState } from "react";
import { shortAddress } from "../../../shared/lib/address-text.ts";
import {
  AddressField,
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
import type { RoleDocument, Viewport } from "../../../shared/ui-spec";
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

function RoleField({ source }: { source: Scenario }) {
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
  return (
    <Field label="권한">
      <MenuButton
        label="권한"
        trigger="field"
        sections={[{ id: "roles", items: [none, ...items] }]}
      >
        <Truncate text={shown} />
      </MenuButton>
    </Field>
  );
}

function AddressSection({ source }: { source: Scenario }) {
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
      <p className="mt-1 break-all text-label text-sub">
        {projectUrl
          ? `프로젝트 주소는 ${shortAddress(projectUrl)}입니다.`
          : "프로젝트 주소가 없습니다. 프로젝트 설정에서 정합니다."}
        {custom && own === undefined && " 비워 두면 프로젝트 주소를 씁니다."}
      </p>
    </PanelSection>
  );
}

/** 아무것도 선택하지 않았을 때의 시나리오 설정 */
export function SettingsPanel({
  source,
  ...reach
}: Reach & { source: Scenario }) {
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
        <RoleField source={source} />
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
      <AddressSection source={source} />
      <ProblemList source={source} problems={problems} reach={reach} />
    </>
  );
}
