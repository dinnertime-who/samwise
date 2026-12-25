export function StartIntro() {
  return (
    <>
      <h1 className="font-bold text-2xl tracking-tight">Samwise</h1>
      <p className="mt-3 break-keep font-semibold text-lg">
        설계가 그대로 화면이 될 때까지
      </p>
      {/* 좁으면 쉼표에서 줄이 바뀐다. */}
      <p className="mt-1.5 break-keep text-muted-foreground">
        <span className="inline-block">컴포넌트와 페이지를 설계하고,</span>{" "}
        <span className="inline-block">
          실제 사이트와 다른 곳을 찾아냅니다.
        </span>
      </p>
    </>
  );
}
