import { workspaceName } from "../../../entities/workspace";
import type { NearbyWorkspaces } from "../../../shared/api";
import { shortenPath } from "../../../shared/lib/display-path";
import { Button, Dialog, Truncate } from "../../../shared/ui";
import { ChoiceRow } from "./choice-row";

/** 고른 폴더의 바깥이나 바로 아래에 있는 워크스페이스를 열게 한다. */
export function NearbyWorkspacesDialog({
  nearby,
  onOpen,
  onCreateHere,
  onClose,
}: {
  nearby: NearbyWorkspaces;
  onOpen: (path: string) => void;
  onCreateHere: () => void;
  onClose: () => void;
}) {
  const inside = nearby.kind === "inside";
  return (
    <Dialog
      open
      width={440}
      title={
        inside
          ? "워크스페이스 안에 있는 폴더입니다"
          : "이 폴더 안에 워크스페이스가 있습니다"
      }
      onClose={onClose}
      actions={
        !inside && <Button onClick={onCreateHere}>이 폴더에 새로 만들기</Button>
      }
    >
      <p className="mb-3 break-all text-muted-foreground">
        {shortenPath(nearby.path)}
      </p>
      <ul className="flex max-h-60 flex-col gap-2 overflow-y-auto">
        {nearby.workspaces.map((workspace, index) => (
          <li key={workspace.path}>
            <ChoiceRow
              icon="folder"
              title={<Truncate text={`${workspaceName(workspace)} 열기`} />}
              description={
                <Truncate text={shortenPath(workspace.path)} keep="end" />
              }
              autoFocus={index === 0}
              onClick={() => onOpen(workspace.path)}
            />
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
