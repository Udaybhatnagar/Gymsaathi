import { config } from '../config.js';

/**
 * Send an approved template message through the WhatsApp Cloud API (automatic mode).
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates
 */
export async function sendTemplate({ gym, phone, templateName, language = 'en', params = [] }) {
  if (!gym.wa_phone_number_id || !gym.wa_access_token) {
    return { ok: false, error: 'WhatsApp API is not connected. Add the phone number ID and access token in Settings.' };
  }
  if (!templateName) {
    return { ok: false, error: 'No approved template name is set for this message type in Settings.' };
  }

  const body = {
    messaging_product: 'whatsapp',
    to: `91${phone}`,
    type: 'template',
    template: {
      name: templateName,
      language: { code: language },
      ...(params.length
        ? { components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p ?? '') })) }] }
        : {}),
    },
  };

  try {
    const res = await fetch(`https://graph.facebook.com/${config.waGraphVersion}/${gym.wa_phone_number_id}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${gym.wa_access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error?.message || `WhatsApp API error (${res.status})` };
    return { ok: true, id: data?.messages?.[0]?.id };
  } catch (err) {
    return { ok: false, error: `Could not reach WhatsApp: ${err.message}` };
  }
}
