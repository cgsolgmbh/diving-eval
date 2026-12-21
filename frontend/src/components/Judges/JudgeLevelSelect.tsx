import { useEffect, useState } from 'react';
import { judgesService } from '../../services/judgesService';

interface JudgeLevelSelectProps {
  value: string[];
  onChange: (levels: string[]) => void;
}

let cachedLevels: string[] | null = null;

/** Multi-select of the judge diploma levels (list comes from the backend). */
export const JudgeLevelSelect = ({ value, onChange }: JudgeLevelSelectProps) => {
  const [levels, setLevels] = useState<string[]>(cachedLevels || []);

  useEffect(() => {
    if (cachedLevels) return;
    judgesService.getOptions().then(o => { cachedLevels = o.levels; setLevels(o.levels); }).catch(() => undefined);
  }, []);

  const toggle = (level: string) =>
    onChange(value.includes(level) ? value.filter(l => l !== level) : [...value, level]);

  return (
    <div className="space-y-1.5">
      {levels.map(level => (
        <label key={level} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" checked={value.includes(level)} onChange={() => toggle(level)} />
          {level}
        </label>
      ))}
      {levels.length === 0 && <p className="text-xs text-gray-400">Loading levels...</p>}
    </div>
  );
};

/** "A; B" -> ["A", "B"] */
export const splitLevels = (value?: string | null): string[] =>
  (value || '').split(';').map(s => s.trim()).filter(Boolean);
