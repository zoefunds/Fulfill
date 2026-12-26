import { createHash } from 'node:crypto';
import { finalizedSuccess } from './verdict-verifier.mjs';

/** Verify a finalized deployment exactly matches the locally prepared case. */
export function checkCaseDeployment({ deployment, decoded, deploymentHash, caseAddress, args, pinnedCodeSha256 }) {
  finalizedSuccess(deployment, decoded, 'deploy', deploymentHash);
  if (typeof deployment.recipient !== 'string' || deployment.recipient.toLowerCase() !== caseAddress.toLowerCase()) throw Error('Wrong case address');
  if (typeof decoded.code !== 'string' || createHash('sha256').update(decoded.code).digest('hex') !== pinnedCodeSha256) throw Error('Unexpected case code');
  if (!(decoded.constructorArgs instanceof Map) || decoded.constructorArgs.size !== 1 || !decoded.constructorArgs.has('args')) throw Error('Unexpected constructor');
  const actual = decoded.constructorArgs.get('args');
  if (!Array.isArray(actual) || actual.length !== args.length || actual.some((item, i) => String(item) !== String(args[i]))) throw Error('Case inputs differ from the approved evidence');
}
