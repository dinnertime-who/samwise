import { useEffect, useState } from "react";
import { fetchChromium, useChromium } from "../../../entities/inspection";
import { errorLine, showAlert } from "../../../entities/workspace";
import {
  type ChromiumState,
  cancelChromiumDownload,
} from "../../../shared/api";
import { Button, Dialog } from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import { sizeText } from "../model/result-line";

const report = (error: unknown) => showAlert(errorLine(error));

function Progress({
  progress,
}: {
  progress: Extract<ChromiumState, { state: "downloading" }>["progress"];
}) {
  if (!progress) return <p role="status">받을 파일을 찾는 중입니다.</p>;
  const { name, received, total } = progress;
  return (
    <>
      <p className="break-all">{name}</p>
      <div
        role="progressbar"
        aria-label="받은 크기"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={received}
        aria-valuetext={`${sizeText(total)} 중 ${sizeText(received)}`}
        className="mt-2 h-2 overflow-hidden rounded-full bg-hit"
      >
        <div
          className="h-full bg-design"
          style={{ width: `${total ? (received / total) * 100 : 0}%` }}
        />
      </div>
      <p className="mt-1 text-label text-sub tabular-nums">
        {sizeText(received)} / {sizeText(total)}
      </p>
    </>
  );
}

/**
 * 검수에 쓰는 브라우저를 받는다. `attempt`가 있으면 열리고, 다 받으면 `onReady`를 부른다.
 */
export function DownloadDialog({
  attempt,
  onReady,
  onClose,
}: {
  attempt: Id | null;
  onReady: () => void;
  onClose: () => void;
}) {
  const chromium = useChromium();
  /** 지금 상태를 Rust에서 확인한 시작. 그 전의 'installed'는 옛 값일 수 있다. */
  const [asked, setAsked] = useState<Id | null>(null);
  const checked = attempt !== null && asked === attempt;

  useEffect(() => {
    if (!attempt) return;
    fetchChromium().then(() => setAsked(attempt), report);
  }, [attempt]);

  const installed = checked && chromium.state === "installed";
  useEffect(() => {
    if (installed) onReady();
  }, [installed, onReady]);

  const downloading = chromium.state === "downloading";
  const retry = checked && !downloading && chromium.state !== "installed";

  return (
    <Dialog
      open={attempt !== null}
      title="검수에 쓸 브라우저 받기"
      cancelLabel={downloading ? "취소" : "닫기"}
      onClose={() => {
        if (downloading) cancelChromiumDownload().catch(report);
        else onClose();
      }}
      actions={
        retry && (
          <Button
            size="lg"
            variant="primary"
            data-autofocus
            onClick={() => fetchChromium().catch(report)}
          >
            다시 받기
          </Button>
        )
      }
    >
      <p className="mb-2">
        검수는 Chromium으로 합니다. 처음 한 번만 받고, 다 받으면 검수를 이어
        갑니다.
      </p>
      {chromium.state === "downloading" && (
        <Progress progress={chromium.progress} />
      )}
      {checked && chromium.state === "missing" && (
        <p role="status">받기를 멈췄습니다. 다시 받으면 처음부터 받습니다.</p>
      )}
      {checked && chromium.state === "failed" && (
        <p role="alert" className="break-all text-actual">
          {chromium.message}
        </p>
      )}
    </Dialog>
  );
}
