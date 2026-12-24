/** 검수한 시각. 오늘과 어제는 말로, 그 밖에는 날짜로 적는다. */
export function timeText(at: number, now: number): string {
  const date = new Date(at);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  const clock = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  if (date.toDateString() === today.toDateString()) return `오늘 ${clock}`;
  if (date.toDateString() === yesterday.toDateString()) return `어제 ${clock}`;
  const year =
    date.getFullYear() === today.getFullYear()
      ? ""
      : `${date.getFullYear()}년 `;
  return `${year}${date.getMonth() + 1}월 ${date.getDate()}일 ${clock}`;
}
