import type { Shortcut } from "../lib/shortcuts.ts";
import type { Commands } from "./commands.ts";

const RUN: Record<Exclude<Shortcut, "enter">, (commands: Commands) => void> = {
  copy: (to) => to.copy(),
  cut: (to) => to.cut(),
  paste: (to) => to.paste(),
  duplicate: (to) => to.duplicate(),
  remove: (to) => to.remove(),
  group: (to) => to.group(),
  ungroup: (to) => to.ungroup(),
  stack: (to) => to.stack(),
  unstack: (to) => to.unstack(),
  front: (to) => to.order("front"),
  forward: (to) => to.order("forward"),
  backward: (to) => to.order("backward"),
  back: (to) => to.order("back"),
  alignLeft: (to) => to.align("left"),
  alignCenter: (to) => to.align("center"),
  alignRight: (to) => to.align("right"),
  alignTop: (to) => to.align("top"),
  alignMiddle: (to) => to.align("middle"),
  alignBottom: (to) => to.align("bottom"),
  selectAll: (to) => to.selectAll(),
  parent: (to) => to.selectParent(),
  clear: (to) => to.clear(),
};

export function runShortcut(
  shortcut: Exclude<Shortcut, "enter">,
  commands: Commands,
): void {
  RUN[shortcut](commands);
}
