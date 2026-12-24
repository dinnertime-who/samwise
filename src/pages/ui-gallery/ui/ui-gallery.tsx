import { EditorExample } from "./editor-example";
import { PartsCatalog } from "./parts-catalog";
import { ResultExample } from "./result-example";
import { ScenarioExample } from "./scenario-example";

export function UiGallery({ view }: { view: string }) {
  if (view === "editor") return <EditorExample />;
  if (view === "scenario") return <ScenarioExample />;
  if (view === "result") return <ResultExample />;
  return <PartsCatalog />;
}
