import { shortenPath } from "../../../shared/lib/display-path";
import { Button, Dialog } from "../../../shared/ui";

/** 새로 만들려는 자리에 워크스페이스가 있을 때 그것을 열지 묻는다. */
export function OpenExistingDialog({
  path,
  onOpen,
  onClose,
}: {
  path: string;
  onOpen: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      title="이미 존재하는 워크스페이스 위치입니다"
      onClose={onClose}
      actions={
        <Button variant="primary" data-autofocus onClick={onOpen}>
          열기
        </Button>
      }
    >
      <p>이 워크스페이스를 여시겠습니까?</p>
      <p className="mt-1 break-all text-muted-foreground">
        {shortenPath(path)}
      </p>
    </Dialog>
  );
}
