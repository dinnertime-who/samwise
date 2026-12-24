/**
 * Rust가 가진 값 하나를 비춘다. 바뀔 때마다 오는 이벤트가 기준이고, 명령의 답은 요청한 뒤에
 * 이벤트가 오지 않았을 때만 담는다. 답이 이벤트보다 늦게 와도 새 값을 옛 값으로 덮지 않는다.
 */
export function mirrorOf<T>(write: (value: T) => void) {
  let events = 0;
  return {
    receive(value: T): void {
      events += 1;
      write(value);
    },
    async read(request: () => Promise<T>): Promise<T> {
      const before = events;
      const value = await request();
      if (events === before) write(value);
      return value;
    },
  };
}
