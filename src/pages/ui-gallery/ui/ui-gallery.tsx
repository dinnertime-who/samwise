import { EditorExample } from "./editor-example";
import { PartsCatalog } from "./parts-catalog";
import { ScenarioExample } from "./scenario-example";

export function UiGallery({ view }: { view: string }) {
  if (view === "editor") return <EditorExample />;
  if (view === "scenario") return <ScenarioExample />;
  return <PartsCatalog />;
}
