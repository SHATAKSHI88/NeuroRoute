import { LlmError } from '../errors.js';

export async function groqChat({ model, messages, json, maxTokens, effort }) {
  const body = { model, messages, temperature: 0, max_completion_tokens: maxTokens };
  if (effort) body.reasoning_effort = effort;
  // Groq's JSON mode needs the word "JSON" somewhere in the prompt.
  if (json) body.response_format = { type: 'json_object' };

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw await LlmError.fromResponse(res);

  const data = await res.json();
  return {
    text: data.choices?.[0]?.message?.content ?? '',
    promptTokens: data.usage?.prompt_tokens ?? 0,
    // For gpt-oss this already includes the hidden reasoning tokens.
    completionTokens: data.usage?.completion_tokens ?? 0,
    finishReason: data.choices?.[0]?.finish_reason ?? 'stop',
  };
}