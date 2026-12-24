import {
  ProblemList,
  type Reach,
  type Scenario,
} from "../../../features/edit-scenario";
import { Button } from "../../../shared/ui";
import { focusEntry } from "./focus-entry";

/** 재생할 수 없는 이유와 고칠 곳 */
export function BlockedPlay({
  source,
  reach,
  onEdit,
}: {
  source: Scenario;
  reach: Reach;
  onEdit: () => void;
}) {
  return (
    <div className="flex min-h-full p-6">
      <div
        ref={focusEntry}
        className="m-auto w-full max-w-100 rounded-xl border border-border bg-background pb-3 [&>section]:border-t-0"
      >
        <ProblemList source={source} problems={source.problems} reach={reach} />
        <div className="px-4">
          <Button onClick={onEdit}>편집으로 가기</Button>
        </div>
      </div>
    </div>
  );
}
