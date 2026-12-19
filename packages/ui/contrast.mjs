import { tokens } from './src/tokens.ts';
function luminance(hex) {
  return hex
    .slice(1)
    .match(/../g)
    .reduce((sum, byte, i) => {
      const x = parseInt(byte, 16) / 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][i] *
          (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
}
for (const theme of ['dark', 'light']) {
  const palette = { ...tokens[theme], ...tokens.fixed };
  let count = 0;
  function check(fg, bg, min = 4.5) {
    const [a, b] = [fg, bg]
      .map((k) => luminance(palette[k]))
      .sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    count++;
    if (ratio < min) {
      console.error(theme, fg, bg, ratio, min);
      process.exitCode = 1;
    }
  }
  for (const bg of ['bg', 'surface', 'surface-raised', 'bg-deep']) {
    for (const fg of [
      'text',
      'text-muted',
      'accent-text',
      'success',
      'warning',
      'danger',
    ])
      check(fg, bg);
    for (const edge of ['border-strong', 'focus-ring', 'text', 'danger'])
      check(edge, bg, 3);
  }
  for (const bg of ['primary', 'primary-hover', 'ink']) check('paper', bg);
  check('ink', 'reserved');
  check('bg', 'text');
  console.log(theme, count, 'pares', process.exitCode ? 'ERROR' : 'OK');
}
