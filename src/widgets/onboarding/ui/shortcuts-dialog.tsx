import { Dialog, Kbd, KbdGroup } from "../../../shared/ui";

const SHORTCUTS: [keys: string[], does: string][] = [
  [["Tab"], "메뉴, 목록, 작업 영역, 패널 사이를 옮깁니다"],
  [["↑", "↓"], "목록과 메뉴의 항목을 옮깁니다"],
  [["Enter"], "항목을 열고, 선택한 요소 안으로 들어갑니다"],
  [["Esc"], "한 단계 위를 선택하고, 메뉴와 창을 닫습니다"],
  [["⌥↑", "⌥↓"], "요소의 순서를 바꿉니다"],
  [["⌥←", "⌥→"], "요소를 다른 프레임 밖이나 안으로 옮깁니다"],
  [["Delete"], "선택한 요소를 지웁니다"],
  [["V", "H"], "고르기와 화면 움직이기 도구를 고릅니다"],
  [["F", "R", "O", "L", "T"], "프레임, 사각형, 원, 선, 텍스트를 그립니다"],
  [["B", "I"], "버튼과 입력창을 그립니다"],
  [["⌘C", "⌘X", "⌘V", "⌘D"], "복사하고, 잘라내고, 붙이고, 복제합니다"],
  [["⌘G", "⇧⌘G"], "프레임으로 묶고 풉니다"],
  [["⇧A", "⌥⇧A"], "간격을 두고 쌓거나 자유롭게 놓습니다"],
  [["[", "]"], "맨 뒤나 맨 앞으로 보냅니다"],
  [["Space"], "누른 채 끌어 화면을 움직입니다"],
  [["⌘0", "⇧1", "⇧2"], "실제 크기, 모두 보기, 선택한 것 보기"],
  [["↑", "↓"], "숫자 칸을 1씩, ⇧와 함께 10씩 바꿉니다"],
  [["⌘Z", "⇧⌘Z"], "되돌리고 다시 합니다"],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      open
      width={440}
      title="키보드로 할 수 있는 일"
      cancelLabel="닫기"
      onClose={onClose}
    >
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
        {SHORTCUTS.map(([keys, does]) => (
          <div key={does} className="contents">
            <dt>
              <KbdGroup>
                {keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </KbdGroup>
            </dt>
            <dd className="break-keep">{does}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
