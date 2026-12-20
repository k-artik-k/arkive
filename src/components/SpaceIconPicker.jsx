import { SPACE_ICON_PRESETS } from '../utils/preferences';
import { SpaceIcon } from './MetaGlyphs';
import './SpaceIconPicker.css';

export default function SpaceIconPicker({ value = '', onChange, compact = false }) {
  return (
    <div
      className={`space-icon-picker ${compact ? 'compact' : ''}`.trim()}
      role="radiogroup"
      aria-label="Space icon"
    >
      {SPACE_ICON_PRESETS.map((preset) => {
        const selected = (value || '') === preset.id;
        return (
          <button
            key={preset.id || 'default'}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`space-icon-choice ${selected ? 'active' : ''}`}
            onClick={() => onChange?.(preset.id)}
            title={preset.label}
            aria-label={preset.label}
          >
            <SpaceIcon icon={preset.id} size={compact ? 13 : 15} />
          </button>
        );
      })}
    </div>
  );
}
