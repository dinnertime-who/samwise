import { Button, Dialog, Icon, SectionTitle } from "../../../shared/ui";

export function MoveDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="'사용자 행'을 워크스페이스로 옮길까요?"
      actions={
        <Button variant="primary" onClick={onClose}>
          컴포넌트 2개 옮기기
        </Button>
      }
    >
      <p className="text-muted-foreground">
        모든 프로젝트의 목록에 나오고, 고치면 쓰는 곳이 모두 바뀝니다. 지금 쓰는
        페이지는 그대로입니다.
      </p>
      <div className="mt-3.5">
        <SectionTitle>안에 든 컴포넌트도 함께 옮깁니다</SectionTitle>
        <p className="flex h-7 items-center gap-2">
          <Icon name="button" className="text-muted-foreground" />
          삭제 버튼
        </p>
      </div>
    </Dialog>
  );
}
