/* Jawab - default nonrahasia bersama.
   Dipakai background (importScripts) dan options.html (script tag).
   Nilai tersimpan pengguna selalu menang atas default ini. */

var JAWAB_DEFAULTS = {
  provider: 'custom',
  openaiKey: '',
  openaiModel: 'gpt-4o-mini',
  anthropicKey: '',
  anthropicModel: 'claude-sonnet-5',
  geminiKey: '',
  geminiModel: 'gemini-2.5-flash',
  customUrl: '',
  customKey: '',
  customModel: '',
  systemPrompt: 'Kamu adalah asisten yang menjawab dengan ringkas, langsung ke inti, dan jelas dalam Bahasa Indonesia.'
};

/* Model ID diverifikasi 2026-10-12 dari dokumentasi resmi:
   - Anthropic: claude-sonnet-5 (pengganti claude-3-5-sonnet-20241022 yang pensiun 2025-10-28)
   - Google: gemini-2.5-flash (pengganti gemini-2.0-flash yang shutdown 2026-06-01)
   - OpenAI: gpt-4o-mini (masih didukung)
   Semua mendukung input gambar (vision). Field ini bisa diedit bebas. */

var JAWAB_MODEL_HINTS = {
  openai: 'cth: gpt-4o-mini, gpt-5-mini',
  anthropic: 'cth: claude-sonnet-5, claude-haiku-4-5',
  gemini: 'cth: gemini-2.5-flash, gemini-3.8-flash',
  custom: 'ID model di endpoint custom-mu'
};

var JAWAB_LIMITS = {
  maxTextChars: 100000,
  maxQuestionChars: 4000,
  maxImageBytes: 5 * 1024 * 1024,
  maxImportItems: 2000,
  maxImportTotalBytes: 50 * 1024 * 1024,
  draftTtlMs: 7 * 24 * 60 * 60 * 1000
};
