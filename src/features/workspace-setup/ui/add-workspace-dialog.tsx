import { useEffect, useState } from "react";
import { Dialog } from "../../../shared/ui";
import type { AddStep } from "../model/add-step";
import { useAddWorkspace } from "../model/use-add-workspace";
import { useFolderDrop } from "../model/use-folder-drop";
import { ChoiceRow } from "./choice-row";
import { CreateWorkspaceDialog } from "./create-workspace-dialog";
import { DropOverlay } from "./drop-overlay";
import { NearbyWorkspacesDialog } from "./nearby-workspaces-dialog";

/** 단계마다 창이 바뀌므로, 다 닫힌 뒤 처음 연 버튼으로 초점을 돌려준다. */
function useReturnFocus() {
  const [opener] = useState(() => document.activeElement);
  useEffect(
    () => () => {
      if (document.activeElement !== document.body) return;
      if (opener instanceof HTMLElement) opener.focus();
    },
    [opener],
  );
}

/** 워크스페이스를 들이는 하나뿐인 입구. 있는 것을 열지 새로 만들지는 고른 폴더를 보고 정한다. */
export function AddWorkspaceDialog({
  start = { type: "choose" },
  onClose,
}: {
  /** 끌어다 놓아 이미 폴더를 골랐으면 그다음 단계부터 보여준다. */
  start?: AddStep;
  onClose: () => void;
}) {
  const { step, browse, take, open, create } = useAddWorkspace(start, onClose);
  const over = useFolderDrop(() => step.type === "choose", take);
  useReturnFocus();

  if (step.type === "create") {
    return <CreateWorkspaceDialog here={step.here} onClose={onClose} />;
  }
  if (step.type === "nearby") {
    const { nearby } = step;
    return (
      <NearbyWorkspacesDialog
        nearby={nearby}
        onOpen={open}
        onCreateHere={() => create(nearby.path)}
        onClose={onClose}
      />
    );
  }
  return (
    <Dialog open width={440} title="워크스페이스 추가" onClose={onClose}>
      <div className="flex flex-col gap-2">
        <ChoiceRow
          icon="folder"
          title="폴더 고르기"
          description="받은 워크스페이스나 git 저장소를 엽니다"
          autoFocus
          onClick={browse}
        />
        <ChoiceRow
          icon="plus"
          title="새로 만들기"
          description="이름과 위치를 정해 새 폴더에서 시작합니다"
          onClick={() => create()}
        />
      </div>
      <p className="mt-3 text-muted-foreground text-xs">
        폴더를 이 창으로 끌어다 놓아도 됩니다.
      </p>
      {over && <DropOverlay />}
      {step.failure && (
        <p role="alert" className="mt-3 break-all text-actual">
          {step.failure}
        </p>
      )}
    </Dialog>
  );
}
