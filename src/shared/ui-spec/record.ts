/**
 * id와 요소 키는 "constructor"처럼 Object의 속성 이름과 같을 수 있으므로
 * Record는 항상 이 함수로 읽는다.
 */
export function own<T>(
  record: Readonly<Record<string, T>>,
  key: string,
): T | undefined {
  return Object.getOwnPropertyDescriptor(record, key)?.value;
}
