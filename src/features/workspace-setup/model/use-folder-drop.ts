import { useEffect, useEffectEvent, useState } from "react";
import { onFileDrag } from "../../../shared/api";

/**
 * 앱 밖에서 끌어온 폴더를 받는다. 창에 들어올 때 `accepts`가 거짓이면 이번 끌기는 모른 척한다.
 * 여러 개면 첫 번째만 쓴다. 받을 수 있는 것이 창 위에 있으면 참을 돌려준다.
 */
export function useFolderDrop(
  accepts: () => boolean,
  onDrop: (path: string) => void,
): boolean {
  const [over, setOver] = useState(false);

  const handle = useEffectEvent(
    (event: Parameters<Parameters<typeof onFileDrag>[0]>[0]) => {
      if (event.type === "over") return;
      if (event.type === "enter") {
        setOver(event.paths.length > 0 && accepts());
        return;
      }
      setOver(false);
      if (event.type === "drop" && accepts() && event.paths[0]) {
        onDrop(event.paths[0]);
      }
    },
  );

  useEffect(() => {
    const listening = onFileDrag((event) => handle(event));
    // 듣지 못해도 '폴더 고르기'로 할 수 있다.
    listening.catch(() => {});
    return () => {
      listening.then((stop) => stop()).catch(() => {});
    };
  }, []);

  return over;
}
