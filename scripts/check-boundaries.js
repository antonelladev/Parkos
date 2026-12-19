import { writeFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'packages/domain/src/boundary-probe.ts';
writeFileSync(file, "import '../../../apps/api/src/index.js';\n", {
  flag: 'wx',
});
try {
  const result = spawnSync('pnpm', ['lint'], { encoding: 'utf8' });
  const output = result.stdout + result.stderr;
  console.log(output);
  if (
    result.status !== 1 ||
    !output.includes('boundary-probe.ts') ||
    !output.includes('no-restricted-imports') ||
    !output.includes('Los paquetes no pueden importar aplicaciones')
  ) {
    throw new Error('No se comprobó el rechazo de la importación');
  }
} finally {
  unlinkSync(file);
}
