import type { Viewport } from "../../../shared/ui-spec";

export const viewportKey = ({ width, height }: Viewport) =>
  `${width}x${height}`;

export const viewportLabel = ({ width, height }: Viewport) =>
  `${width} × ${height}`;
