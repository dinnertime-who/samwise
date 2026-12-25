import {
  Check,
  ChevronDown,
  ChevronRight,
  Component,
  Folder,
  House,
  type LucideIcon,
  Plus,
  TriangleAlert,
  X,
} from "lucide-react";

const ICONS = {
  component: Component,
  plus: Plus,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  check: Check,
  close: X,
  warning: TriangleAlert,
  folder: Folder,
  home: House,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** shadcn 부품은 크기 클래스가 없는 아이콘을 16으로 그린다. */
const SIZE = { 14: "size-3.5", 16: "size-4", 20: "size-5" };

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
