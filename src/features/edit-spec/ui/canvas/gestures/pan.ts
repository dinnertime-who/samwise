import { followPointer } from "../../follow-pointer.ts";
import type { Camera } from "../use-camera.ts";
import type { Down } from "./context.ts";

/** 작업 영역을 끌어 움직인다. */
export function startPan(camera: Camera, down: Down): void {
  let { clientX: x, clientY: y } = down;
  followPointer(down, {
    move: (event) => {
      camera.pan({ x: event.clientX - x, y: event.clientY - y });
      x = event.clientX;
      y = event.clientY;
    },
    end: () => {},
  });
}
