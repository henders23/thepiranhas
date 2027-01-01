// Where every bone is when a robot's standing still, for build.py. Needs Node's --experimental-transform-types.
import { writeFileSync } from 'node:fs'
import { resting } from '../../src/engine/robots.ts'
writeFileSync(process.argv[2], JSON.stringify(resting()))
