import type { ComponentProps, CSSProperties } from "react";
import type { Frame } from "./space.ts";

export function frameStyle(
  { center, width, height, angle }: Frame,
  outset = 0,
): CSSProperties {
  return {
    left: center.x - width / 2 - outset,
    top: center.y - height / 2 - outset,
    width: width + outset * 2,
    height: height + outset * 2,
    ...(angle !== 0 && { rotate: `${angle}deg` }),
  };
}

/** 작업 영역 위에 겹쳐 그리는 상자 */
export function FrameBox({
  frame,
  outset,
  className = "",
  ...rest
}: ComponentProps<"div"> & { frame: Frame; outset?: number }) {
  return (
    <div
      {...rest}
      className={`absolute ${className}`}
      style={frameStyle(frame, outset)}
    />
  );
}
