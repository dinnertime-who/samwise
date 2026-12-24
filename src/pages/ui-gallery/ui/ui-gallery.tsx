import { EditorExample } from "./editor-example";
import { PartsCatalog } from "./parts-catalog";

export function UiGallery({ view }: { view: string }) {
  return view === "editor" ? <EditorExample /> : <PartsCatalog />;
}
