import type { ParsePromptResponse } from '@ryokougo/shared';
import { useState } from 'react';
import { parsePrompt } from '../api';

type Props = {
  disabled: boolean;
  onFound: (response: ParsePromptResponse) => void;
};

const SOURCE_NOTES = {
  gemini: 'Filled by Gemini.',
  groq: 'Filled by Groq.',
  regex: 'Filled by simple text matching.',
};

export default function PromptBox({ disabled, onFound }: Props) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function fillForm() {
    setLoading(true);
    setNote(null);
    setProblem(null);
    try {
      const response = await parsePrompt(text.trim());
      if (Object.keys(response.constraints).length === 0) {
        setNote(
          'Nothing in that text could be used. Fill in the form by hand.',
        );
      } else {
        setNote(`${SOURCE_NOTES[response.source]} Check the values below.`);
        onFound(response);
      }
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : 'Something went wrong.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor="trip-description" className="block text-sm font-medium">
        Describe your trip
      </label>
      <textarea
        id="trip-description"
        rows={3}
        maxLength={500}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="w-full rounded border border-line bg-surface px-2 py-1.5 text-sm"
      />
      <p className="text-xs text-muted">
        For example: 3 relaxed days in Kyoto with temples, 15000 yen a day. This
        only fills in the form. You still press Plan trip.
      </p>
      <button
        type="button"
        disabled={disabled || loading || text.trim() === ''}
        onClick={fillForm}
        className="w-full rounded border border-line bg-surface px-3 py-2 text-sm font-medium hover:bg-raised disabled:opacity-50"
      >
        {loading ? 'Reading...' : 'Fill form'}
      </button>
      {note && (
        <p role="status" className="animate-fade-up text-sm text-ink">
          {note}
        </p>
      )}
      {problem && (
        <p role="alert" className="text-sm text-red-200">
          {problem}
        </p>
      )}
    </div>
  );
}
