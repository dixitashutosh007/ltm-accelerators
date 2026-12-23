/** The OpenAI-compatible HTTP API that Amazon Bedrock serves for open-weight models and for fine-tuning jobs. */
export interface Endpoint { baseUrl: string; apiKey: string }

/** Reads the endpoint from the environment. The key is an Amazon Bedrock API key; it is never written anywhere. */
export function endpoint(env: NodeJS.ProcessEnv = process.env): Endpoint {
  const baseUrl = env.OPENAI_BASE_URL?.replace(/\/$/, ''), apiKey = env.OPENAI_API_KEY;
  if (!baseUrl || !apiKey) throw new Error('Set OPENAI_BASE_URL (for example https://bedrock-mantle.us-west-2.api.aws/v1) and OPENAI_API_KEY (an Amazon Bedrock API key).');
  // The key must only ever go to AWS, whatever OPENAI_BASE_URL another tool may have set.
  if (!/^https:\/\/bedrock-(mantle|runtime)\.[a-z0-9-]+\.(api\.aws|amazonaws\.com)(\/|$)/.test(baseUrl)) throw new Error(`OPENAI_BASE_URL is not an Amazon Bedrock endpoint: ${baseUrl}`);
  return { baseUrl, apiKey };
}

const RETRY = new Set([408, 429, 500, 502, 503, 504]);
export async function call(ep: Endpoint, method: string, path: string, body?: unknown, retries = 4): Promise<any> {
  const form = body instanceof FormData;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${ep.baseUrl}${path}`, {
      method, signal: AbortSignal.timeout(180_000),
      headers: { Authorization: `Bearer ${ep.apiKey}`, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body)
    });
    if (res.ok) return res.json();
    const text = await res.text();
    if (!RETRY.has(res.status) || attempt >= retries) throw new Error(`${method} ${path} failed: ${res.status} ${text.slice(0, 500)}`);
    await new Promise(r => setTimeout(r, 1000 * 2 ** attempt));
  }
}
