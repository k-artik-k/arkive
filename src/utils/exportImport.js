import { apiExportData, apiImportData } from '../api';
import { formatLocalDateTag } from './dateHelpers';

function getMonthBounds(ym) {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (month < 1 || month > 12) return null;
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${match[1]}-${match[2]}-01`,
    end: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function resolveExportRange(rangeType, options = {}) {
  const now = new Date();
  const today = formatLocalDateTag(now);

  switch (rangeType) {
    case 'week': {
      const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      return { from: formatLocalDateTag(startDate), to: today, label: `week-${today}` };
    }
    case 'last30': {
      const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      return { from: formatLocalDateTag(startDate), to: today, label: `30days-${today}` };
    }
    case 'single-month': {
      const bounds = getMonthBounds(options.month);
      if (!bounds) throw new Error('Choose a valid month.');
      return { from: bounds.start, to: bounds.end, label: options.month };
    }
    case 'month-range': {
      const startBounds = getMonthBounds(options.fromMonth);
      const endBounds = getMonthBounds(options.toMonth);
      if (!startBounds || !endBounds) throw new Error('Choose valid start and end months.');
      if (startBounds.start > endBounds.end) {
        throw new Error('Start month must be before or equal to end month.');
      }
      return {
        from: startBounds.start,
        to: endBounds.end,
        label: `${options.fromMonth}_to_${options.toMonth}`,
      };
    }
    case 'year': {
      const year = String(options.year || '').trim();
      if (!/^\d{4}$/.test(year)) throw new Error('Enter a valid 4-digit year.');
      return { from: `${year}-01-01`, to: `${year}-12-31`, label: year };
    }
    case 'custom': {
      const from = String(options.from || '').trim();
      const to = String(options.to || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        throw new Error('Select valid start and end dates.');
      }
      if (from > to) {
        throw new Error('Start date must be on or before end date.');
      }
      return { from, to, label: `${from}_to_${to}` };
    }
    case 'all':
    default:
      return { from: '', to: '', label: `all-${today}` };
  }
}

export async function exportAllData({ from = '', to = '', label = '' } = {}) {
  const exportData = await apiExportData({ from, to });

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `arkive-export-${label || new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  return { count: Array.isArray(exportData.posts) ? exportData.posts.length : 0 };
}

export async function importData(jsonFile) {
  const text = await jsonFile.text();
  const data = JSON.parse(text);
  if (!data || !data.version) {
    throw new Error('Invalid export file');
  }
  return apiImportData(data);
}
