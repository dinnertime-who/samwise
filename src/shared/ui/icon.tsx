import {
  ArrowDownUp,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleQuestionMark,
  Component,
  Crosshair,
  File,
  Folder,
  House,
  ListFilter,
  type LucideIcon,
  Minus,
  Plus,
  RectangleHorizontal,
  Search,
  Square,
  SquareDashed,
  TextCursorInput,
  TriangleAlert,
  Type,
  Undo2,
  X,
} from "lucide-react";

const ICONS = {
  box: Square,
  text: Type,
  input: TextCursorInput,
  button: RectangleHorizontal,
  group: SquareDashed,
  component: Component,
  page: File,
  search: Search,
  plus: Plus,
  minus: Minus,
  "chevron-up": ChevronUp,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  back: ArrowLeft,
  check: Check,
  close: X,
  help: CircleQuestionMark,
  undo: Undo2,
  filter: ListFilter,
  sort: ArrowDownUp,
  warning: TriangleAlert,
  folder: Folder,
  home: House,
  target: Crosshair,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export const ICON_NAMES = Object.keys(ICONS) as IconName[];

/** shadcn 부품은 크기 클래스가 없는 아이콘을 16으로 그린다. */
const SIZE = { 12: "size-3", 14: "size-3.5", 16: "size-4", 20: "size-5" };

type IconProps = {
  name: IconName;
  /** 기본 16, 메뉴 20, 글자 옆 14 */
  size?: keyof typeof SIZE;
  className?: string;
};

/** 꾸밈용이다. 뜻은 옆의 글자나 부모의 aria-label 로 전한다. */
export function Icon({ name, size = 16, className = "" }: IconProps) {
  const Glyph = ICONS[name];
  return (
    <Glyph
      aria-hidden="true"
      className={`shrink-0 ${SIZE[size]} ${className}`}
    />
  );
}
