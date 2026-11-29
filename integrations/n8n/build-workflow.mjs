import { readFileSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { dialogueReplies, intents, needs } from '../../src/lib/assistant-contract.ts'

const output = name => new URL(name, import.meta.url)
const read = name => readFileSync(output(name), 'utf8')
const validators = stripTypeScriptTypes(read('../../src/lib/assistant-contract.ts'), { mode: 'transform' })
  .replace(/^export /gm, '').trim()
const prompt = read('prompt.md').trim()
const nullableText = { type: ['string', 'null'] }
const properties = {
  intent: { type: 'string', enum: intents },
  due_from: nullableText, due_through: nullableText, protect_through: nullableText,
  person_ref: nullableText, currency: nullableText,
  needs: { type: ['string', 'null'], enum: [...needs, null] },
  reply_key: { type: ['string', 'null'], enum: [...Object.keys(dialogueReplies), null] },
}
const modelSchema = { type: 'object', additionalProperties: false, properties, required: Object.keys(properties) }
let sequence = 0
function node(name, type, typeVersion, position, parameters, extra = {}) {
  const id = '2f094e3e-65e2-401f-8000-' + String(++sequence).padStart(12, '0')
  return { parameters, id, name, type, typeVersion, position, ...extra }
}
const base = 'n8n-nodes-base.'
const ai = '@n8n/n8n-nodes-langchain.'
const code = (name, position, suffix) => node(name, base + 'code', 2, position, { jsCode: validators + '\n\n' + suffix })
const headers = { entries: [{ name: 'Content-Type', value: 'application/json; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }] }
const respond = (name, position, code, responseBody) => node(name, base + 'respondToWebhook', 1.4, position, {
  respondWith: 'json', responseBody, options: { responseCode: code, responseHeaders: headers },
})
const nodes = [
  node('Webhook de Nexo', base + 'webhook', 2, [0, 0], {
    httpMethod: 'POST', path: 'nexo-app', authentication: 'headerAuth', responseMode: 'responseNode', options: {},
  }, { webhookId: '2f094e3e-65e2-401f-8000-202611290001' }),
  code('Validar entrada', [240, 0], `
const request = $input.first().json.body;
return [{ json: isAssistantRequest(request) ? { valid: true, request } : { valid: false } }];
`.trim()),
  node('¿Entrada válida?', base + 'if', 2.2, [480, 0], {
    conditions: {
      options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [{
        id: '2f094e3e-65e2-401f-8000-202611290002',
        leftValue: '={{ $json.valid }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true },
      }],
      combinator: 'and',
    },
    options: {},
  }),
  node('Interpretar mensaje', ai + 'chainLlm', 1.7, [720, -120], {
    promptType: 'define', text: '={{ JSON.stringify($json.request) }}', hasOutputParser: true,
    messages: { messageValues: [{ type: 'SystemMessagePromptTemplate', message: prompt }] },
  }, { onError: 'continueErrorOutput', retryOnFail: false }),
  node('Modelo de lenguaje', ai + 'lmChatOpenAi', 1.2, [720, 100], {
    model: { __rl: true, mode: 'id', value: 'gpt-4.1-mini' },
    options: { temperature: 0, timeout: 10000, maxRetries: 0, maxTokens: 450 },
  }),
  node('Esquema de decisión', ai + 'outputParserStructured', 1.3, [900, 100], {
    schemaType: 'manual', inputSchema: JSON.stringify(modelSchema, null, 2), autoFix: false,
  }),
  code('Validar decisión', [1080, -160], `
const request = $('Validar entrada').first().json.request;
let candidate = $input.first().json;
for (let step = 0; step < 4; step++) {
  if (typeof candidate === 'string') {
    try { candidate = JSON.parse(candidate); } catch { candidate = null; break; }
  } else if (candidate && typeof candidate === 'object' && !Object.hasOwn(candidate, 'intent')) {
    candidate = candidate.output ?? candidate.text ?? candidate.response?.text ?? null;
  } else break;
}
if (candidate && typeof candidate === 'object' && isAssistantRequest(request)
  && !['version', 'request_id', 'reply'].some(key => Object.hasOwn(candidate, key))) {
  const { reply_key, ...decision } = candidate;
  const option = typeof reply_key === 'string' && Object.hasOwn(dialogueReplies, reply_key) ? dialogueReplies[reply_key] : null;
  const validReply = decision.intent === 'chat' ? option?.kind === 'chat'
    : decision.intent === 'clarify' ? reply_key === null || (option && option.kind === decision.needs)
    : reply_key === null;
  if (validReply) {
    const body = request.version === 2
      ? { version: 2, request_id: request.request_id, ...decision, reply: option?.text ?? null }
      : { version: 1, request_id: request.request_id, ...decision,
          ...(decision.intent === 'chat' ? { intent: 'clarify', needs: 'request' } : {}) };
    if (isAssistantResponse(body, request)) return [{ json: { code: 200, body } }];
  }
}
return [{ json: { code: 502, body: { error: 'invalid_model_output' } } }];
`.trim()),
  respond('Devolver decisión', [1320, -160], '={{ $json.code }}', '={{ $json.body }}'),
  respond('Devolver error de entrada', [720, 340], 400, '{"error":"invalid_request"}'),
  respond('Devolver error del modelo', [1080, 40], 502, '{"error":"model_unavailable"}'),
]
const link = (node, type = 'main') => ({ node, type, index: 0 })
const connections = {
  'Webhook de Nexo': { main: [[link('Validar entrada')]] },
  'Validar entrada': { main: [[link('¿Entrada válida?')]] },
  '¿Entrada válida?': { main: [[link('Interpretar mensaje')], [link('Devolver error de entrada')]] },
  'Interpretar mensaje': { main: [[link('Validar decisión')], [link('Devolver error del modelo')]] },
  'Modelo de lenguaje': { ai_languageModel: [[link('Interpretar mensaje', 'ai_languageModel')]] },
  'Esquema de decisión': { ai_outputParser: [[link('Interpretar mensaje', 'ai_outputParser')]] },
  'Validar decisión': { main: [[link('Devolver decisión')]] },
}
const json = JSON.stringify({
  name: 'Nexo · Asistente de pagos', active: false, nodes, connections, pinData: {},
  settings: {
    executionOrder: 'v1', saveDataErrorExecution: 'none', saveDataSuccessExecution: 'none',
    saveManualExecutions: false, saveExecutionProgress: false,
  },
}, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (json !== read('nexo-assistant.n8n.json').replaceAll('\r\n', '\n')) {
    throw new Error('El archivo JSON no coincide con el contrato y el prompt actuales.')
  }
} else writeFileSync(output('nexo-assistant.n8n.json'), json, 'utf8')
