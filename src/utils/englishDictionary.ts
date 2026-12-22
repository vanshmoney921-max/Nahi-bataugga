export interface EnglishDictDefinition {
  definition: string;
  example?: string;
  synonyms: string[];
}

export interface EnglishDictMeaning {
  partOfSpeech: string;
  definitions: EnglishDictDefinition[];
  synonyms: string[];
}

export interface EnglishDictEntry {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  meanings: EnglishDictMeaning[];
  sourceUrl?: string;
}

export type EnglishDictResult =
  | { status: 'ok'; entry: EnglishDictEntry }
  | { status: 'not_found'; word: string }
  | { status: 'error'; word: string; message: string };

const cache = new Map<string, EnglishDictResult>();

function normalizeQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9-]+$/gi, '');
}

export async function lookupEnglishWord(
  rawQuery: string,
  signal?: AbortSignal
): Promise<EnglishDictResult> {
  const word = normalizeQuery(rawQuery);
  if (!word || word.length < 2) {
    return { status: 'not_found', word };
  }

  const cached = cache.get(word);
  if (cached) return cached;

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
      { signal }
    );

    if (res.status === 404) {
      const result: EnglishDictResult = { status: 'not_found', word };
      cache.set(word, result);
      return result;
    }

    if (!res.ok) {
      return { status: 'error', word, message: 'Dictionary service unavailable right now.' };
    }

    const data = (await res.json()) as Array<{
      word?: string;
      phonetic?: string;
      phonetics?: Array<{ text?: string; audio?: string }>;
      meanings?: Array<{
        partOfSpeech?: string;
        definitions?: Array<{
          definition?: string;
          example?: string;
          synonyms?: string[];
        }>;
        synonyms?: string[];
      }>;
      sourceUrls?: string[];
    }>;

    if (!Array.isArray(data) || data.length === 0) {
      const result: EnglishDictResult = { status: 'not_found', word };
      cache.set(word, result);
      return result;
    }

    const first = data[0];
    const phoneticText =
      first.phonetic || first.phonetics?.find((p) => p.text && p.text.trim())?.text;
    const rawAudio = first.phonetics?.find((p) => p.audio && p.audio.trim())?.audio;
    const audioUrl = rawAudio
      ? rawAudio.startsWith('//')
        ? `https:${rawAudio}`
        : rawAudio
      : undefined;

    const meanings: EnglishDictMeaning[] = [];
    for (const item of data.slice(0, 2)) {
      for (const m of item.meanings || []) {
        const defs: EnglishDictDefinition[] = (m.definitions || [])
          .filter((d) => d.definition && d.definition.trim())
          .slice(0, 4)
          .map((d) => ({
            definition: d.definition!.trim(),
            example: d.example?.trim(),
            synonyms: Array.isArray(d.synonyms) ? d.synonyms.slice(0, 5) : [],
          }));
        if (defs.length === 0) continue;
        meanings.push({
          partOfSpeech: m.partOfSpeech || 'term',
          definitions: defs,
          synonyms: Array.isArray(m.synonyms) ? m.synonyms.slice(0, 6) : [],
        });
      }
    }

    if (meanings.length === 0) {
      const result: EnglishDictResult = { status: 'not_found', word };
      cache.set(word, result);
      return result;
    }

    const result: EnglishDictResult = {
      status: 'ok',
      entry: {
        word: first.word || word,
        phonetic: phoneticText,
        audioUrl,
        meanings: meanings.slice(0, 5),
        sourceUrl: first.sourceUrls?.[0],
      },
    };
    cache.set(word, result);
    return result;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      status: 'error',
      word,
      message: 'Could not reach the online dictionary. Check your connection.',
    };
  }
}
