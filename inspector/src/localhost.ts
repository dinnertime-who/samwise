/* 실행 전 확인이 없는 동안은 이 기기의 주소만 검수한다. 확인이 생기면 이 파일을 없앤다. */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** 검수할 수 없는 주소면 그 호스트를, 있으면 안 되는 것이 없으면 null을 돌려준다. */
export function nonLocalHost(url: string): string | null {
  const { hostname } = new URL(url);
  return LOCAL_HOSTS.has(hostname) ? null : hostname;
}
