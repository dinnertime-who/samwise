let epoch = 0;

/** 연 워크스페이스가 바뀔 때마다 는다. 앞 워크스페이스의 늦은 결과를 거른다. */
export function epochNow(): number {
  return epoch;
}

export function nextEpoch(): void {
  epoch += 1;
}
