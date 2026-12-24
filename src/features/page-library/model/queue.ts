let queue: Promise<unknown> = Promise.resolve();

/**
 * 페이지를 고르고, 옮기고, 여는 일을 온 순서대로 하나씩 한다. 문서를 떠나는 일은 겹치면
 * 버려지기 때문이다.
 */
export function inOrder(task: () => Promise<void>): Promise<void> {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}
