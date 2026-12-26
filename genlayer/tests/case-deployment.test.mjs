import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkCaseDeployment } from '../case-deployment.mjs';

function fixture() {
  const caseAddress='0x'+'ab'.repeat(20), deploymentHash='0x'+'12'.repeat(32), code='fixture code';
  const args=['reference','delivery',1n,'["https://example.org/"]'];
  return { caseAddress, deploymentHash, args, pinnedCodeSha256:createHash('sha256').update(code).digest('hex'),
    deployment:{hash:deploymentHash,recipient:caseAddress,statusName:'FINALIZED',lifecycle:{state:'finalized',outcome:'accepted'},txExecutionResultName:'FINISHED_WITH_RETURN',num_of_initial_validators:5,consensus_data:{leader_receipt:[{execution_result:'SUCCESS',result:{status:'return'}}]}},
    decoded:{type:'deploy',leaderOnly:false,code,constructorArgs:new Map([['args',args]])} };
}
test('accepts an exact finalized case deployment',()=>assert.doesNotThrow(()=>checkCaseDeployment(fixture())));
test('rejects altered evidence, wrong code and provisional deployment',()=>{
  for(const mutate of [x=>x.decoded.constructorArgs=new Map([['args',['other',...x.args.slice(1)]]]),x=>x.decoded.code='other',x=>x.deployment.statusName='ACCEPTED',x=>x.deployment.recipient='0x'+'cd'.repeat(20)]){
    const x=fixture();mutate(x);assert.throws(()=>checkCaseDeployment(x));
  }
});
