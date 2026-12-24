/** 받은 크기와 전체 크기. 1MB는 1,048,576바이트다. */
export function sizeText(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
