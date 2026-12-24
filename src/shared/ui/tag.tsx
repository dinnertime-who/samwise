import type { ReactNode } from "react";
import { Badge } from "#kit/badge";

/** 워크스페이스와 프로젝트를 색이 아니라 글자로 구분한다. */
export function Tag({ children }: { children: ReactNode }) {
  return <Badge variant="secondary">{children}</Badge>;
}
