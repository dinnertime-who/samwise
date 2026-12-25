import {
  ColorField,
  Field,
  NumberField,
  Select,
  TextField,
} from "../../../../shared/ui";
import type { ElementOfType, PaintedElement } from "../../../../shared/ui-spec";
import {
  formatPadding,
  fromColorValue,
  parsePadding,
  toColorValue,
} from "../../model/values.ts";

type PaintProps = PaintedElement["props"];
type Shadow = NonNullable<PaintProps["shadow"]>;
type Padding = ElementOfType<"Container">["props"]["padding"];
export type SetProps = (props: Record<string, unknown>) => void;

const STYLES = [
  { value: "solid", label: "실선" },
  { value: "dashed", label: "점선" },
] as const;

const NEW_SHADOW = { x: 0, y: 2, blur: 8, spread: 0 };

const SHADOW_PARTS: { key: keyof typeof NEW_SHADOW; label: string }[] = [
  { key: "x", label: "가로" },
  { key: "y", label: "세로" },
  { key: "blur", label: "흐림" },
  { key: "spread", label: "퍼짐" },
];

/** 색을 지우면 '없음'이고, 색을 적으면 두께와 모양이 아래에 나온다. */
function BorderField({ props, set }: { props: PaintProps; set: SetProps }) {
  const { border } = props;
  return (
    <>
      <Field label="테두리">
        <ColorField
          label="테두리"
          value={toColorValue(border?.color ?? null)}
          onCommit={(value) =>
            set({
              border: value && {
                width: border?.width ?? 1,
                style: border?.style ?? "solid",
                color: fromColorValue(value),
              },
            })
          }
        />
      </Field>
      {border && (
        <Field label="">
          <div className="grid w-full grid-cols-2 gap-1.5">
            <NumberField
              label="테두리 두께"
              value={border.width}
              min={0}
              onCommit={(width) => set({ border: { ...border, width } })}
            />
            <Select
              label="테두리 선"
              value={border.style}
              options={STYLES}
              onChange={(style) => set({ border: { ...border, style } })}
            />
          </div>
        </Field>
      )}
    </>
  );
}

function ShadowParts({ shadow, set }: { shadow: Shadow; set: SetProps }) {
  return (
    <Field label="">
      <div className="grid w-full grid-cols-4 gap-1">
        {SHADOW_PARTS.map(({ key, label }) => (
          <span key={key} className="flex min-w-0 flex-col">
            <NumberField
              label={`그림자 ${label}`}
              value={shadow[key]}
              min={key === "blur" ? 0 : undefined}
              onCommit={(value) => set({ shadow: { ...shadow, [key]: value } })}
            />
            <span
              aria-hidden="true"
              className="text-center text-2xs text-muted-foreground"
            >
              {label}
            </span>
          </span>
        ))}
      </div>
    </Field>
  );
}

export function PaddingField({
  padding,
  set,
}: {
  padding: Padding;
  set: SetProps;
}) {
  return (
    <Field label="안쪽 여백">
      <TextField
        label="안쪽 여백"
        value={formatPadding(padding)}
        onCommit={(text) => {
          const next = parsePadding(text);
          if (next) set({ padding: next });
        }}
      />
    </Field>
  );
}

/** 배경, 테두리, 둥글기, 그림자 */
export function LookFields({
  props,
  set,
}: {
  props: PaintProps;
  set: SetProps;
}) {
  const { background, shadow } = props;
  return (
    <>
      <Field label="배경">
        <ColorField
          label="배경"
          value={toColorValue(background)}
          onCommit={(value) =>
            set({ background: value && fromColorValue(value) })
          }
        />
      </Field>
      <BorderField props={props} set={set} />
      {"radius" in props && (
        <Field label="둥글기">
          <NumberField
            label="둥글기"
            value={props.radius}
            min={0}
            onCommit={(radius) => set({ radius })}
          />
        </Field>
      )}
      <Field label="그림자">
        <ColorField
          label="그림자"
          value={toColorValue(shadow?.color ?? null)}
          onCommit={(value) =>
            set({
              shadow: value && {
                ...(shadow ?? NEW_SHADOW),
                color: fromColorValue(value),
              },
            })
          }
        />
      </Field>
      {shadow && <ShadowParts shadow={shadow} set={set} />}
    </>
  );
}
