import { useState } from "react";
import {
  Button,
  Checkbox,
  ColorField,
  type ColorValue,
  Field,
  NumberField,
  PanelHeader,
  PanelSection,
  Segmented,
  Select,
  Tag,
  TextField,
} from "../../../shared/ui";

const WIDTHS = [
  { value: "hug", label: "내용" },
  { value: "fill", label: "채우기" },
  { value: "fixed", label: "고정" },
] as const;

const FONTS = [
  { value: "pretendard", label: "Pretendard" },
  { value: "system", label: "시스템 글꼴" },
];

export function ExamplePanel({ onMove }: { onMove: () => void }) {
  const [text, setText] = useState("로그인");
  const [width, setWidth] = useState<(typeof WIDTHS)[number]["value"]>("fill");
  const [height, setHeight] = useState(44);
  const [fill, setFill] = useState<ColorValue | null>({
    hex: "#2563eb",
    opacity: 100,
  });
  const [border, setBorder] = useState<ColorValue | null>(null);
  const [font, setFont] = useState("pretendard");
  const [underline, setUnderline] = useState(false);

  return (
    <>
      <PanelHeader
        title="기본 버튼"
        actions={<Button variant="text">원본 열기</Button>}
      />
      <PanelSection title="소속">
        <p className="flex items-center gap-3 text-muted-foreground">
          <Tag>워크스페이스</Tag>모든 프로젝트가 함께 씀
        </p>
        <Button variant="text" className="mt-2" onClick={onMove}>
          워크스페이스로 옮기기
        </Button>
      </PanelSection>
      <PanelSection title="여기서 바꾸는 값">
        <Field label="글자" changed={text !== "버튼"}>
          <TextField label="글자" value={text} onCommit={setText} />
        </Field>
        <div className="mb-2.5 ml-18 flex justify-between text-xs text-muted-foreground">
          <span>원본은 '버튼'</span>
          <Button variant="text" icon="undo" onClick={() => setText("버튼")}>
            원본 값으로
          </Button>
        </div>
        <Field label="너비">
          <Segmented
            label="너비"
            value={width}
            options={WIDTHS}
            onChange={setWidth}
          />
        </Field>
      </PanelSection>
      <PanelSection title="값">
        <Field label="높이">
          <NumberField
            label="높이"
            value={height}
            min={0}
            onCommit={setHeight}
          />
        </Field>
        <Field label="배경">
          <ColorField label="배경" value={fill} onCommit={setFill} />
        </Field>
        <Field label="테두리">
          <ColorField label="테두리" value={border} onCommit={setBorder} />
        </Field>
        <Field label="글꼴">
          <Select
            label="글꼴"
            value={font}
            options={FONTS}
            onChange={setFont}
          />
        </Field>
        <Checkbox label="밑줄" checked={underline} onChange={setUnderline} />
        <Checkbox
          label="로그인한 상태로 시작"
          checked={false}
          onChange={setUnderline}
          disabledReason="로그인 시나리오가 없습니다"
        />
      </PanelSection>
    </>
  );
}
