import type { DeletionPreview } from "../../../shared/api/index.ts";

/** 파일과 함께 이 기기에서 지우는 것을 알리는 문장들 */
export function deletionLines({
  passwords,
  passwordsUnknown,
  approvals,
  results,
}: DeletionPreview): string[] {
  const items = [
    passwords > 0 && `비밀번호 ${passwords}개`,
    approvals > 0 && "확인 기록",
    results > 0 && `검수 결과 ${results}개`,
  ].filter(Boolean);
  const lines: string[] = [];
  if (items.length > 0) {
    lines.push(`이 기기에서 ${items.join(", ")}도 지웁니다.`);
  }
  if (passwordsUnknown) {
    lines.push(
      "보안 저장소를 열 수 없어 비밀번호가 있는지 확인하지 못했습니다. 있으면 함께 지웁니다.",
    );
  }
  if (lines.length === 0) return ["이 기기에서 함께 지울 것은 없습니다."];
  lines.push(
    "같은 워크스페이스가 다른 폴더에도 있으면 그쪽에서 쓰던 기록도 지워집니다.",
  );
  return lines;
}
