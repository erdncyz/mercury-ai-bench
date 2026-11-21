import assert from 'node:assert/strict'
import { test } from 'node:test'
import { estimateFit, GIB } from '../shared/local/models.ts'
import { parseLocalModel, parseLeaderboard, kvSize, refreshLocal, localFresh } from '../shared/local/sources.ts'
const now = new Date().toISOString()
const config = { num_hidden_layers: 32, num_attention_heads: 32, num_key_value_heads: 8, hidden_size: 4096, max_position_embeddings: 8192, quantization: { bits: 4 } }
const raw = { id: 'mlx-community/Test', sha: 'abc123', lastModified: now, siblings: [{rfilename:'model.safetensors',size:4*GIB}], cardData: { base_model: 'x/Test' } }
const model = parseLocalModel(raw,config,'MLX',now)[0]
const apple = {backend:'apple',ram:16,vram:0,reserve:4,context:4096}
test('actual weight bytes and GQA FP16 KV cache determine memory, not parameter counts',()=>{
 assert.equal(kvSize(config).kvBytesPerToken, 131072)
 assert.equal(model.bytes,4*GIB)
 const fit=estimateFit(model,apple)
 assert.equal(fit.kv,0.5)
 assert.equal(fit.required,5.6)
 assert.equal(fit.status,'comfortable')
 assert.equal(estimateFit(model,{...apple,ram:5}).status,'too-large')
})
test('MLX needs Apple Silicon; GPU capacity never adds system RAM',()=>{
 assert.equal(estimateFit(model,{...apple,backend:'cpu'}).status,'unsupported')
 const gguf={...model,format:'GGUF'}
 assert.equal(estimateFit(gguf,{...apple,backend:'gpu',ram:256,vram:4,reserve:1}).status,'too-large')
 assert.equal(estimateFit(gguf,{...apple,context:16384}).status,'unsupported')
})
test('unknown cache and invalid inputs cannot claim fit',()=>{
 assert.equal(estimateFit({...model,kvBytesPerToken:null},apple).status,'unknown')
 assert.equal(estimateFit(model,{...apple,ram:NaN}).status,'unsupported')
 assert.equal(estimateFit(model,{...apple,context:0}).status,'unsupported')
})
test('GGUF quants are separate and incomplete shards never become full model sizes',()=>{
 const gguf={...raw,siblings:[{rfilename:'Test-Q4_K_M.gguf',size:GIB},{rfilename:'Test-Q8_0.gguf',size:2*GIB}]}
 const rows=parseLocalModel(gguf,config,'GGUF',now)
 assert.deepEqual(rows.map(r=>r.bytes),[GIB,2*GIB])
 assert.equal(parseLocalModel({...raw,siblings:[{rfilename:'model-00001-of-00002.safetensors',size:GIB}]},config,'MLX',now).length,0)
 assert.equal(parseLocalModel({...raw,siblings:[{rfilename:'model.safetensors'}]},config,'MLX',now).length,0)
})
test('benchmark keeps exact identity, precision and zero; rejects flagged rows and partial data',()=>{
 const row={eval_name:'test',fullname:'x/Test','Average ⬆️':0,Precision:'bfloat16',Flagged:false,'Available on the hub':true,IFEval:0,'Submission Date':'2025-01-01'}
 const parsed=parseLeaderboard({rows:[{row},{row:{...row,Flagged:true}},{row:{...row,fullname:'<script>'}}]})
 assert.equal(parsed.length,1); assert.equal(parsed[0].average,0);assert.equal(parsed[0].precision,'bfloat16');assert.equal(parsed[0].metrics.IFEval,0)
 assert.throws(()=>parseLeaderboard({rows:[],partial:true}))
})
test('upstream failure keeps previous observations and retrieval dates with an hourly retry',async()=>{
 const previous={models:[model],benchmarks:[],checkedAt:now,sources:[{id:'mlx',status:'ok',fetchedAt:now}]}
 const result=await refreshLocal(previous,async()=>{throw new Error('offline')},now)
 assert.equal(result.models[0].collectedAt,now)
 assert.equal(result.sources[0].status,'stale')
 assert.equal(result.sources[0].fetchedAt,now)
 assert.equal(localFresh(result,Date.parse(now)+3600001),false)
})
test('nonstandard attention stays unknown and draft models are not standalone recommendations',()=>{
 assert.equal(kvSize({...config,kv_lora_rank:512}).kvBytesPerToken,null)
 assert.equal(kvSize({...config,layer_types:['linear_attention','full_attention']}).kvBytesPerToken,null)
 assert.equal(parseLocalModel({...raw,id:'x/Small-Draft-GGUF'},config,'GGUF',now).length,0)
 assert.equal(parseLocalModel({...raw,id:'mlx-community/Model-OptiQ-2bit'},config,'MLX',now)[0].quant,'OptiQ-2bit')
})
