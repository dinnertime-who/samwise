import { useState } from "react";
import {
  IconButton,
  ListButton,
  PanelHeader,
  Select,
  Tree,
} from "../../../shared/ui";
import { COMPONENTS, ELEMENTS } from "./sample-data";

const FILTERS = [
  { value: "all", label: "소속: 모두" },
  { value: "workspace", label: "워크스페이스" },
  { value: "project", label: "이 프로젝트" },
];

const SORTS = [
  { value: "category", label: "분류순" },
  { value: "name", label: "이름순" },
  { value: "recent", label: "최근 수정순" },
];

export function ExampleList() {
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("category");
  const [opened, setOpened] = useState("로그인 카드");
  const [selected, setSelected] = useState("기본 버튼");

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <PanelHeader
          title="컴포넌트"
          actions={
            <>
              <IconButton icon="search" label="찾기" />
              <IconButton icon="plus" label="새 컴포넌트" />
            </>
          }
        />
        <div className="flex gap-1.5 px-4 pb-0.5">
          <Select
            label="소속 필터"
            size="sm"
            icon="filter"
            value={filter}
            options={FILTERS}
            onChange={setFilter}
          />
          <Select
            label="정렬"
            size="sm"
            icon="sort"
            value={sort}
            options={SORTS}
            onChange={setSort}
          />
        </div>
        <Tree
          label="컴포넌트"
          groups={COMPONENTS}
          openId={opened}
          onOpen={setOpened}
        />
      </div>
      <div className="max-h-1/2 shrink-0 overflow-y-auto border-border border-t pb-2">
        <PanelHeader title={`${opened}의 요소`} />
        <Tree
          label={`${opened}의 요소`}
          groups={ELEMENTS}
          selectedId={selected}
          onOpen={setSelected}
        />
        <ListButton icon="plus">요소 추가</ListButton>
      </div>
    </>
  );
}
