import { lazy, Suspense } from "react";
import { AppShell } from "../widgets/app-shell";

// 부품을 한눈에 보는 화면. 개발 서버의 `/?ui`, `/?ui=editor`, `/?ui=scenario` 에서만 열리고
// 배포 번들에는 들어가지 않는다.
const UiGallery = import.meta.env.DEV
  ? lazy(() => import("../pages/ui-gallery"))
  : null;

function App() {
  const view = new URLSearchParams(window.location.search).get("ui");
  if (UiGallery && view !== null) {
    return (
      <Suspense>
        <UiGallery view={view} />
      </Suspense>
    );
  }
  return <AppShell>{null}</AppShell>;
}

export default App;
