import { MenuButton, type MenuSection } from "../../../shared/ui";

const nothing = () => {};

const WORKSPACES: MenuSection[] = [
  {
    id: "recent",
    title: "최근 워크스페이스",
    items: [
      {
        id: "company",
        label: "회사 명세",
        hint: "~/work/company-spec",
        checked: true,
        onSelect: nothing,
      },
      {
        id: "mine",
        label: "개인 작업",
        hint: "~/side/my-spec",
        checked: false,
        onSelect: nothing,
      },
      {
        id: "agency",
        label: "외주 명세",
        checked: false,
        disabledReason: "폴더를 찾을 수 없음",
        onSelect: nothing,
      },
    ],
  },
  {
    id: "open",
    items: [
      { id: "new", label: "새 워크스페이스", icon: "plus", onSelect: nothing },
      { id: "folder", label: "폴더 열기", icon: "folder", onSelect: nothing },
      { id: "start", label: "첫 화면으로", icon: "home", onSelect: nothing },
    ],
  },
  {
    id: "manage",
    items: [
      { id: "rename", label: "워크스페이스 이름 바꾸기", onSelect: nothing },
      { id: "reveal", label: "폴더 보기", onSelect: nothing },
    ],
  },
];

const PROJECTS: MenuSection[] = [
  {
    id: "projects",
    title: "회사 명세의 프로젝트",
    items: [
      ["관리자 웹", 6],
      ["고객 웹", 9],
      ["이벤트 웹", 2],
    ].map(([name, pages], index) => ({
      id: String(name),
      label: String(name),
      hint: `페이지 ${pages}개`,
      checked: index === 0,
      onSelect: nothing,
    })),
  },
  {
    id: "manage",
    items: [
      { id: "new", label: "새 프로젝트", icon: "plus", onSelect: nothing },
      { id: "settings", label: "프로젝트 설정", onSelect: nothing },
    ],
  },
];

export function TitleMenus() {
  return (
    <>
      <MenuButton label="워크스페이스" sections={WORKSPACES} width={288}>
        <span className="truncate">회사 명세</span>
      </MenuButton>
      <span aria-hidden="true">/</span>
      <MenuButton label="프로젝트" sections={PROJECTS}>
        <span className="truncate">관리자 웹</span>
      </MenuButton>
    </>
  );
}
