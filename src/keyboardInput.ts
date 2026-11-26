// ESC [ 2 0 0 ~ と ESC [ 2 0 1 ~
const PASTE_START = [0x1b, 0x5b, 0x32, 0x30, 0x30, 0x7e];
const PASTE_END = [0x1b, 0x5b, 0x32, 0x30, 0x31, 0x7e];
const ENTER = new Uint8Array([0x0d]);

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
  return bytes.length >= prefix.length && prefix.every((b, i) => bytes[i] === b);
}

function endsWith(bytes: Uint8Array, suffix: number[]): boolean {
  const offset = bytes.length - suffix.length;
  return offset >= 0 && suffix.every((b, i) => bytes[offset + i] === b);
}

/** UTF-8 で 1 文字ぶんのバイト列か。 */
function isSingleCharacter(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  const first = bytes[0];
  const expected = first < 0x80 ? 1 : first < 0xe0 ? 2 : first < 0xf0 ? 3 : 4;
  return bytes.length === expected;
}

/**
 * 画面キーボードの入力を、キーを打ったときのバイト列に直す。
 *
 * 端末部品は画面キーボードの 1 打鍵ごとに「貼り付け」として送ってくる。
 * そのままだと return が改行の貼り付けになってコマンドが実行されず、
 * エディタも 1 文字ごとに貼り付け扱いになる。1 文字だけの貼り付けは
 * 打鍵とみなして囲みを外し、改行は Enter に読み替える。
 * 囲みは複数回に分かれて届くことがあるので、閉じるまで溜める。
 */
export function createKeyboardInputFilter(send: (bytes: Uint8Array) => void) {
  let pending: Uint8Array | null = null;

  return (bytes: Uint8Array) => {
    if (!pending && !startsWith(bytes, PASTE_START)) {
      send(bytes);
      return;
    }
    const joined: Uint8Array = pending ? new Uint8Array(pending.length + bytes.length) : bytes;
    if (pending) {
      joined.set(pending);
      joined.set(bytes, pending.length);
    }
    if (!endsWith(joined, PASTE_END)) {
      pending = joined;
      return;
    }
    pending = null;
    const body = joined.subarray(PASTE_START.length, joined.length - PASTE_END.length);
    if (!isSingleCharacter(body)) send(joined);
    else if (body[0] === 0x0a || body[0] === 0x0d) send(ENTER);
    else send(body);
  };
}
