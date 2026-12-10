/** 首屏关键内容（分组布局与卡片）完成首次绘制后，放行背景图与可达性探测 */
let painted = false;
let resolvePainted: (() => void) | undefined;

const paintedPromise = new Promise<void>((resolve) => {
  resolvePainted = resolve;
});

export function markFirstScreenPainted() {
  if (painted) return;
  painted = true;
  resolvePainted?.();
}

export function whenFirstScreenPainted(): Promise<void> {
  return painted ? Promise.resolve() : paintedPromise;
}
