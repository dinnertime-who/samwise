import {
  IconButton,
  MenuButton,
  TextField,
  Truncate,
} from "../../../shared/ui";
import type { Action, FillValue } from "../../../shared/ui-spec";

const VALUE_LABEL: Record<FillValue["type"], string> = {
  text: "고정 글자",
  accountName: "계정 아이디",
  accountPassword: "계정 비밀번호",
};

function ValueFields({
  action,
  hasRole,
  password,
  onChange,
}: {
  action: Extract<Action, { type: "fill" }>;
  hasRole: boolean;
  /** 대상이 비밀번호 종류의 입력창이다 */
  password: boolean;
  onChange: (action: Action) => void;
}) {
  const { value } = action;
  const items = (Object.keys(VALUE_LABEL) as FillValue["type"][]).map(
    (type) => ({
      id: type,
      label: VALUE_LABEL[type],
      checked: value?.type === type,
      disabledReason:
        type !== "text" && !hasRole ? "권한을 먼저 골라 주세요" : undefined,
      onSelect: () => {
        if (value?.type === type) return;
        const next = type === "text" ? { type, text: "" } : { type };
        onChange({ ...action, value: next });
      },
    }),
  );
  return (
    <div className="mt-1">
      <MenuButton
        label="입력값"
        trigger="field"
        sections={[{ id: "values", items }]}
      >
        <Truncate text={value ? VALUE_LABEL[value.type] : "입력값 고르기"} />
      </MenuButton>
      {value?.type === "text" && (
        <TextField
          label="입력할 글자"
          placeholder="입력할 글자"
          value={value.text}
          onCommit={(text) =>
            onChange({ ...action, value: { ...value, text } })
          }
          className="mt-1"
        />
      )}
      {value?.type === "text" && password && (
        <p className="mt-1 text-label text-sub">
          이 글자는 파일과 git에 저장됩니다. 실제 비밀번호는 권한에 등록하세요.
        </p>
      )}
    </div>
  );
}

export function ActionRow({
  action,
  index,
  count,
  target,
  hasRole,
  password,
  onChange,
  onPick,
  onMove,
  onRemove,
}: {
  action: Action;
  index: number;
  count: number;
  target: string;
  hasRole: boolean;
  password: boolean;
  onChange: (action: Action) => void;
  onPick: () => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const number = index + 1;
  return (
    <li className="flex gap-3 border-line border-b py-2.5">
      <span aria-hidden="true" className="w-3 shrink-0 text-sub">
        {number}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {action.type === "click" ? "누르기" : "글자 입력"}
            </p>
            <p className="break-words text-caption">{target}</p>
          </div>
          <IconButton
            icon="target"
            label={`${number}번 행동의 대상 고르기`}
            onClick={onPick}
          />
        </div>
        {action.type === "fill" && (
          <ValueFields
            action={action}
            hasRole={hasRole}
            password={password}
            onChange={onChange}
          />
        )}
        <div className="mt-1 flex justify-end gap-0.5">
          <IconButton
            icon="chevron-up"
            label={`${number}번 행동을 위로`}
            disabledReason={index === 0 ? "맨 앞입니다" : undefined}
            onClick={() => onMove(-1)}
          />
          <IconButton
            icon="chevron-down"
            label={`${number}번 행동을 아래로`}
            disabledReason={index === count - 1 ? "맨 뒤입니다" : undefined}
            onClick={() => onMove(1)}
          />
          <IconButton
            icon="close"
            label={`${number}번 행동 지우기`}
            onClick={onRemove}
          />
        </div>
      </div>
    </li>
  );
}
