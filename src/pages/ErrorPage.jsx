import { useNavigate } from 'react-router-dom';
import OpenBookIllustration from '../components/OpenBookIllustration';
import './ErrorPage.css';

const ERROR_PRESETS = {
  404: {
    code: '404',
    variant: 'missing',
    label: 'Missing Chapter',
    title: 'This page could not be found',
    description: 'The chapter you requested does not exist, or the entry was moved to Trash.',
  },
  403: {
    code: '403',
    variant: 'sealed',
    label: 'Volume Sealed',
    title: 'Access unavailable',
    description: 'You do not have permission to open this space or entry. Ask the owner to share it with your username.',
  },
  429: {
    code: '429',
    variant: 'broken',
    label: 'Rate Limited',
    title: 'Too many requests',
    description: 'Please pause a brief moment before trying that again.',
  },
  network: {
    code: 'OFFLINE',
    variant: 'network',
    label: 'Connection Lost',
    title: 'Unable to reach arKive',
    description: 'Your device appears offline or the request timed out. Check your connection and try again.',
  },
  500: {
    code: '500',
    variant: 'broken',
    label: 'Unexpected Error',
    title: 'A page slipped out of place',
    description: 'arKive encountered an unexpected problem while loading this view.',
  },
};

export default function ErrorPage({
  code = '404',
  title,
  description,
  detail = '',
  embedded = false,
  onRetry,
}) {
  const navigate = useNavigate();
  const preset = ERROR_PRESETS[code] || ERROR_PRESETS[500];
  const heading = title || preset.title;
  const copy = description || preset.description;

  return (
    <div className={`error-page ${embedded ? 'embedded' : 'standalone'}`}>
      <div className="error-card">
        <OpenBookIllustration variant={preset.variant} />
        <div className="error-badge">
          {preset.code} · {preset.label}
        </div>
        <h1 className="error-title">{heading}</h1>
        <p className="error-description">{copy}</p>
        {detail && <div className="error-technical">{detail}</div>}
        <div className="error-actions">
          {onRetry && (
            <button type="button" className="btn btn-primary" onClick={onRetry}>
              Try again
            </button>
          )}
          <button
            type="button"
            className={`btn ${onRetry ? 'btn-ghost' : 'btn-primary'}`}
            onClick={() => navigate('/', { replace: true })}
          >
            Go home
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>
            Go back
          </button>
        </div>
      </div>
    </div>
  );
}
