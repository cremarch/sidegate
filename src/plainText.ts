// iOS の「スマート句読点」は、入力した -- を — に、' や " を曲がった引用符に置き換える。
// コマンドとしては別の文字になって動かなくなるので、元の文字に戻す。
const REPLACEMENTS: [RegExp, string][] = [
  [/—/g, '--'],
  [/–/g, '-'],
  [/[‘’]/g, "'"],
  [/[“”]/g, '"'],
  [/…/g, '...'],
];

export function toPlainText(text: string): string {
  return REPLACEMENTS.reduce((result, [pattern, plain]) => result.replace(pattern, plain), text);
}
