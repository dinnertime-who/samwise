import { useState } from "react";
import type { Box } from "../../../shared/inspection";
import { ringBox } from "../model/frame.ts";

export interface Size {
  width: number;
  height: number;
}

/** 이미지 둘레의 여백. 가장자리 요소의 테두리가 잘리지 않을 자리다. */
export const PAD = 12;

type ShotProps = {
  src: string;
  alt: string;
  /** 이미지의 px과 CSS px의 비 */
  scale: number;
  /** 참이면 CSS px 1:1로, 아니면 폭에 맞춰 보여준다 */
  actualSize: boolean;
  ring?: { box: Box; className: string } | null;
  /** 이미지의 CSS px 크기를 알게 됐을 때 */
  onSize?(size: Size): void;
};

function Ring({ box, className }: { box: Box; className: string }) {
  const { x, y, width, height } = ringBox(box);
  return (
    <span
      aria-hidden="true"
      data-ring=""
      className={`pointer-events-none absolute border-3 ${className}`}
      style={{ left: x, top: y, width, height }}
    >
      <span className="absolute inset-0 border-2 border-background" />
    </span>
  );
}

/** 결과 이미지 한 장. 스크롤하는 flex 칸 안에 가운데로 놓인다. */
export function Shot({ src, alt, scale, actualSize, ring, onSize }: ShotProps) {
  const [size, setSize] = useState<Size | null>(null);
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <p className="m-auto p-4 text-muted-foreground">
        이미지를 읽지 못했습니다.
      </p>
    );
  }
  const full = size ? size.width + PAD * 2 : undefined;
  return (
    <div
      className="m-auto shrink-0"
      style={{
        padding: PAD,
        width: actualSize ? full : "100%",
        maxWidth: full,
      }}
    >
      <div className="relative">
        <img
          src={src}
          alt={alt}
          draggable={false}
          decoding="async"
          className="block h-auto w-full"
          onLoad={({ currentTarget }) => {
            const next = {
              width: currentTarget.naturalWidth / scale,
              height: currentTarget.naturalHeight / scale,
            };
            setSize(next);
            onSize?.(next);
          }}
          onError={() => setBroken(true)}
        />
        {actualSize && ring && <Ring {...ring} />}
      </div>
    </div>
  );
}
