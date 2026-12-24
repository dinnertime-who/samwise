export interface FontFile {
  family: string;
  weightMin: number;
  weightMax: number;
  italic: boolean;
  fileName: string;
  hash: string;
  url: string;
}

interface FontEnvironment {
  fonts: Pick<FontFaceSet, "add" | "delete">;
  FontFace: typeof FontFace;
}

/** 지금 문서에 등록한 글꼴. 불러오는 중인 것도 들어 있다. */
const registered = new Set<FontFace>();

function createFace(font: FontFile, Face: typeof FontFace): FontFace {
  const { weightMin, weightMax } = font;
  return new Face(font.family, `url(${JSON.stringify(font.url)})`, {
    weight:
      weightMin === weightMax ? `${weightMin}` : `${weightMin} ${weightMax}`,
    style: font.italic ? "italic" : "normal",
  });
}

/**
 * 글꼴을 문서에 등록한다. 앞서 등록한 것은 모두 뺀다. shadow root 안의 @font-face는
 * 쓰이지 않으므로 문서 전체에 등록한다. 불러오지 못한 파일 이름을 돌려준다.
 */
export async function registerFonts(
  fonts: FontFile[],
  environment: FontEnvironment = { fonts: document.fonts, FontFace },
): Promise<{ failed: string[] }> {
  for (const face of registered) environment.fonts.delete(face);
  registered.clear();
  const failed: string[] = [];
  const loading = fonts.map(async (font) => {
    let face: FontFace | undefined;
    try {
      face = createFace(font, environment.FontFace);
      // 기다리기 전에 넣어야 다음 호출이 이 글꼴까지 뺀다.
      environment.fonts.add(face);
      registered.add(face);
      await face.load();
    } catch {
      if (face) {
        environment.fonts.delete(face);
        registered.delete(face);
      }
      failed.push(font.fileName);
    }
  });
  await Promise.all(loading);
  return { failed };
}
