import { LlmError } from '../errors.js';

export async function geminiChat({ model, messages, json, maxTokens }) {
  // Gemini wants the system prompt separate and calls the assistant role "model".
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  const body = {
    contents,
    generationConfig: {
      temperature: 0,
      maxOutputTokens: maxTokens,
      ...(json ? { responseMimeType: 'application/json' } : {}),
    },
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
  };

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    }
  );
  if (!res.ok) throw await LlmError.fromResponse(res);

  const data = await res.json();
  const candidate = data.candidates?.[0];
  const u = data.usageMetadata ?? {};
  return {
    text: (candidate?.content?.parts ?? []).map((p) => p.text ?? '').join(''),
    promptTokens: u.promptTokenCount ?? 0,
    completionTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
    finishReason: candidate?.finishReason === 'MAX_TOKENS' ? 'length' : 'stop',
  };
}