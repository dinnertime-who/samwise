import type { ReactNode } from "react";

const PATHS = {
  box: <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />,
  text: <path d="M3 4V3h10v1M8 3v10M6.3 13h3.4" />,
  input: (
    <>
      <rect x="1.5" y="4.5" width="13" height="7" rx="1.5" />
      <path d="M4 7v2" />
    </>
  ),
  button: <rect x="1.5" y="4.5" width="13" height="7" rx="3.5" />,
  group: (
    <>
      <rect
        x="2"
        y="2"
        width="12"
        height="12"
        rx="1.5"
        strokeDasharray="2.4 1.8"
      />
      <rect x="5" y="5" width="6" height="6" rx="1" />
    </>
  ),
  component: (
    <path d="M8 1.6 10.9 4.5 8 7.4 5.1 4.5zM8 8.6l2.9 2.9L8 14.4l-2.9-2.9zM4.5 5.1 7.4 8l-2.9 2.9L1.6 8zM11.5 5.1 14.4 8l-2.9 2.9L8.6 8z" />
  ),
  page: <path d="M4 1.8h5.2L12.5 5v9.2H4zM9 1.8V5.2h3.4" />,
  search: (
    <>
      <circle cx="7" cy="7" r="4.3" />
      <path d="m10.2 10.2 3.6 3.6" />
    </>
  ),
  plus: <path d="M8 3v10M3 8h10" />,
  minus: <path d="M3 8h10" />,
  "chevron-up": <path d="m4.5 9.5 3.5-3.5 3.5 3.5" />,
  "chevron-down": <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />,
  "chevron-right": <path d="m6.5 4.5 3.5 3.5-3.5 3.5" />,
  back: <path d="M9.5 3.5 5 8l4.5 4.5M5 8h9" />,
  check: <path d="m3.5 8.4 3 3 6-6.6" />,
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  help: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.6-.8 1.2M8 11.3v.1" />
    </>
  ),
  undo: <path d="M5.5 3 2.8 5.7l2.7 2.7M3 5.7h6.2a3.6 3.6 0 0 1 0 7.2H6.5" />,
  filter: <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />,
  sort: <path d="M5 3v10M2.8 10.8 5 13l2.2-2.2M11 13V3M8.8 5.2 11 3l2.2 2.2" />,
  warning: <path d="M8 2.2 14.6 13.5H1.4zM8 6.4v3.2M8 11.6v.1" />,
  folder: <path d="M2 12.5v-9h4l1.5 1.8H14v7.2z" />,
  target: (
    <>
      <circle cx="8" cy="8" r="4.6" />
      <path d="M8 1.4v3.4M8 11.2v3.4M1.4 8h3.4M11.2 8h3.4" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export const ICON_NAMES = Object.keys(PATHS) as IconName[];

type IconProps = {
  name: IconName;
  /** 기본 16, 메뉴 20, 글자 옆 14 */
  size?: 14 | 16 | 20;
  className?: string;
};

/** 꾸밈용이다. 뜻은 옆의 글자나 부모의 aria-label 로 전한다. */
export function Icon({ name, size = 16, className = "" }: IconProps) {
  return (
    <svg
      className={`shrink-0 ${className}`}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
