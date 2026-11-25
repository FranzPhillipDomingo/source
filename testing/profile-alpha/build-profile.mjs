import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildProfile, profilePath, rootProfilePath } from '../0.1.0-beta.1/build-profile.mjs';

export { buildProfile, profilePath, rootProfilePath };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const payload = JSON.stringify(buildProfile(), null, 2) + '\n';
  writeFileSync(rootProfilePath, payload);
  writeFileSync(profilePath, payload);
}
