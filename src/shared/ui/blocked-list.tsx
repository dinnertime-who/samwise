import { Icon } from "./icon";
import { Tag } from "./tag";
import { Truncate } from "./truncate";

/** 목록 끝에 두는, 열 수 없는 항목과 그 이유 */
export function BlockedList({
  label,
  items,
}: {
  label: string;
  items: { key: string; name: string; tag?: string; reason?: string }[];
}) {
  if (items.length === 0) return null;
  return (
    <>
      <h3 className="px-4 pt-3 pb-1 text-xs text-muted-foreground">
        열 수 없음
      </h3>
      <ul aria-label={label}>
        {items.map((item) => (
          <li key={item.key} className="mx-2 flex gap-2 px-2 py-1">
            <Icon name="close" className="mt-0.5 text-actual" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Truncate text={item.name} className="flex-1" />
                {item.tag && <Tag>{item.tag}</Tag>}
              </div>
              <p className="break-keep text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {item.reason}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
