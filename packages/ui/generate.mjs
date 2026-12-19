import { tokens } from './src/tokens.ts';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
function vars(obj) {
  return Object.entries(obj)
    .map(([k, v]) => '--' + k + ': ' + v + ';')
    .join('\n');
}
export const css = `
:root,[data-theme="dark"]{color-scheme:dark;${vars(tokens.dark)}}
[data-theme="light"]{color-scheme:light;${vars(tokens.light)}}
@theme inline {
${Object.keys({ ...tokens.dark, ...tokens.fixed })
  .map(
    (k) =>
      '--color-' + (k === 'text-muted' ? 'muted' : k) + ': var(--' + k + ');',
  )
  .join('\n')}
${vars(tokens.scale)}
}
:root{ ${vars({ ...tokens.fixed, ...tokens.scale })} }
[data-theme]{background-color:var(--bg);color:var(--text)}
@media (prefers-reduced-motion: reduce){
*,*::before,*::after{animation:none!important;transition:none!important}
}
`;
if (process.argv[1] === fileURLToPath(import.meta.url))
  writeFileSync(new URL('./src/theme.css', import.meta.url), css);
