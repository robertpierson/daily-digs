// Ask a local AI model how likely a person is to give each answer.
// Runs Qwen2.5-0.5B-Instruct on your own machine (no API, no cost). Resumable.
//
//   cd tools && npm install && node score.mjs
//
// Writes tools/ai-scores.json: { prompt: { answer: logprob } }  (higher = more likely said)
import { AutoTokenizer, AutoModelForCausalLM, Tensor } from '@huggingface/transformers';
import { readFileSync, writeFileSync, existsSync } from 'fs';

const MODEL = 'onnx-community/Qwen2.5-0.5B-Instruct';
const here = new URL('.', import.meta.url);
const extras = JSON.parse(readFileSync(new URL('extras.json', here), 'utf8'));
const outFile = new URL('ai-scores.json', here);
const out = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : {};

const tok = await AutoTokenizer.from_pretrained(MODEL);
const model = await AutoModelForCausalLM.from_pretrained(MODEL, { dtype: 'int8' });

const lse = (a, off, V) => {
  let m = -Infinity; for (let i = 0; i < V; i++) m = Math.max(m, a[off + i]);
  let s = 0; for (let i = 0; i < V; i++) s += Math.exp(a[off + i] - m);
  return m + Math.log(s);
};
// log P(answer | "<prompt>. Reply with only the answer.")
async function logprob(q, answer) {
  const prefix = tok.apply_chat_template([{ role: 'user', content: `${q}. Reply with only the answer.` }], { add_generation_prompt: true, tokenize: false });
  const pre = tok.encode(prefix, { add_special_tokens: false });
  const ans = tok.encode(answer[0].toUpperCase() + answer.slice(1), { add_special_tokens: false });
  const ids = [...pre, ...ans];
  const t = a => new Tensor('int64', BigInt64Array.from(a), [1, ids.length]);
  const { logits } = await model({ input_ids: t(ids.map(BigInt)), attention_mask: t(ids.map(() => 1n)) });
  const d = logits.data, V = logits.dims[2];
  let s = 0;
  ans.forEach((id, k) => { const off = (pre.length - 1 + k) * V; s += d[off + id] - lse(d, off, V); });
  return +s.toFixed(3);
}

const total = Object.values(extras).reduce((n, rows) => n + rows.length, 0);
let done = 0, t0 = Date.now();
for (const [q, rows] of Object.entries(extras)) {
  out[q] ||= {};
  for (const { a } of rows) {
    done++;
    if (a[0] in out[q]) continue;
    out[q][a[0]] = await logprob(q, a[0]);
    if (done % 200 === 0) {
      writeFileSync(outFile, JSON.stringify(out));
      console.log(`${done}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
  }
  writeFileSync(outFile, JSON.stringify(out));
}
console.log('done', done);
