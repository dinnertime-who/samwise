import type { TreeGroup, TreeNode } from "../../../shared/ui";

const WORKSPACE = "워크스페이스";
const PROJECT = "프로젝트";

const item = (id: string, icon: TreeNode["icon"], tag: string): TreeNode => ({
  id,
  label: id,
  icon,
  tag,
});

export const COMPONENTS: TreeGroup[] = [
  {
    id: "text",
    title: "글자",
    items: [
      item("제목 글자", "text", WORKSPACE),
      item("본문 글자", "text", WORKSPACE),
    ],
  },
  {
    id: "button",
    title: "버튼",
    items: [
      item("기본 버튼", "button", WORKSPACE),
      item("보조 버튼", "button", WORKSPACE),
      item("삭제 버튼", "button", PROJECT),
    ],
  },
  {
    id: "input",
    title: "입력",
    items: [item("입력창", "input", WORKSPACE)],
  },
  {
    id: "login",
    title: "로그인",
    items: [item("로그인 카드", "group", PROJECT)],
  },
  {
    id: "user",
    title: "사용자",
    items: [
      item("사용자 행", "group", PROJECT),
      item("빈 목록 안내", "group", WORKSPACE),
    ],
  },
];

const element = (label: string, icon: TreeNode["icon"]): TreeNode => ({
  id: label,
  label,
  icon,
});

export const ELEMENTS: TreeGroup[] = [
  {
    id: "elements",
    items: [
      {
        ...element("카드", "box"),
        children: [
          element("제목", "text"),
          element("이메일 라벨", "text"),
          element("이메일", "input"),
          element("비밀번호 라벨", "text"),
          element("비밀번호", "input"),
          element("기본 버튼", "button"),
        ],
      },
    ],
  },
];
