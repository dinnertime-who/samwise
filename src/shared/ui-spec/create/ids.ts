const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const ID_LENGTH = 16;
/** 글자마다 고르게 뽑히도록 이 값 이상의 바이트는 버린다. */
const BYTE_LIMIT = 256 - (256 % ALPHABET.length);

export function createId(): string {
  let id = "";
  while (id.length < ID_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
    for (const byte of bytes) {
      if (byte < BYTE_LIMIT && id.length < ID_LENGTH) {
        id += ALPHABET[byte % ALPHABET.length];
      }
    }
  }
  return id;
}
