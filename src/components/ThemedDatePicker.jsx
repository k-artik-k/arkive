import { useEffect, useMemo, useRef, useState } from 'react';
import { getDaysInMonth, getFirstDayOfMonth, MONTH_ABBR, MONTHS } from '../utils/dateHelpers';
import { CloseIcon } from './MetaGlyphs';
import './ThemedDatePicker.css';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseDateValue(val) {
  const m = String(val || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]) - 1,
    day: Number(m[3]),
  };
}

function parseDateTimeValue(val) {
  const m = String(val || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]) - 1,
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
  };
}

function parseMonthValue(val) {
  const m = String(val || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1 };
}

function parseTimeValue(val) {
  const m = String(val || '').match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  return { hour: Number(m[1]), minute: Number(m[2]) };
}

function compareYMD(a, b) {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function formatTriggerLabel(mode, value, placeholder) {
  if (!value) return placeholder;
  if (mode === 'date') {
    const p = parseDateValue(value);
    if (!p) return value;
    return `${MONTH_ABBR[p.month]} ${p.day}, ${p.year}`;
  }
  if (mode === 'datetime') {
    const p = parseDateTimeValue(value);
    if (!p) return value;
    return `${MONTH_ABBR[p.month]} ${p.day}, ${p.year} · ${pad2(p.hour)}:${pad2(p.minute)}`;
  }
  if (mode === 'month') {
    const p = parseMonthValue(value);
    if (!p) return value;
    return `${MONTH_ABBR[p.month]} ${p.year}`;
  }
  if (mode === 'time') {
    return value;
  }
  return value;
}

function getSmartFutureDefaultTime(nowDate) {
  const candidate = new Date(nowDate.getTime() + 60 * 60 * 1000);
  const sameDay =
    candidate.getFullYear() === nowDate.getFullYear() &&
    candidate.getMonth() === nowDate.getMonth() &&
    candidate.getDate() === nowDate.getDate();
  if (sameDay) {
    return { hour: candidate.getHours(), minute: candidate.getMinutes() };
  }
  return { hour: 23, minute: 59 };
}

export default function ThemedDatePicker({
  id,
  mode = 'date', // 'date' | 'datetime' | 'month' | 'time'
  value = '',
  onChange,
  placeholder = 'Select',
  clearable = false,
  disablePast = false,
  className = '',
  ariaLabel = '',
}) {
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pos, setPos] = useState({ top: 0, left: 0, isSheet: false });

  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const todayObj = useMemo(
    () => ({
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    }),
    [now]
  );

  const initialView = useMemo(() => {
    if (mode === 'month') {
      const p = parseMonthValue(value);
      return { year: p?.year ?? todayObj.year, month: p?.month ?? todayObj.month };
    }
    if (mode === 'datetime') {
      const p = parseDateTimeValue(value);
      return { year: p?.year ?? todayObj.year, month: p?.month ?? todayObj.month };
    }
    const p = parseDateValue(value);
    return { year: p?.year ?? todayObj.year, month: p?.month ?? todayObj.month };
  }, [mode, value, todayObj.year, todayObj.month]);

  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);

  const selectedDate =
    mode === 'datetime' ? parseDateTimeValue(value) : mode === 'date' ? parseDateValue(value) : null;
  const selectedMonth = mode === 'month' ? parseMonthValue(value) : null;
  const selectedTime =
    mode === 'datetime'
      ? parseDateTimeValue(value) || { hour: 9, minute: 0 }
      : mode === 'time'
        ? parseTimeValue(value) || { hour: 22, minute: 0 }
        : { hour: 9, minute: 0 };

  function syncViewFromValue(refDate) {
    if (mode === 'month') {
      const p = parseMonthValue(value);
      setViewYear(p?.year ?? refDate.getFullYear());
      setViewMonth(p?.month ?? refDate.getMonth());
    } else if (mode === 'datetime') {
      const p = parseDateTimeValue(value);
      setViewYear(p?.year ?? refDate.getFullYear());
      setViewMonth(p?.month ?? refDate.getMonth());
    } else {
      const p = parseDateValue(value);
      setViewYear(p?.year ?? refDate.getFullYear());
      setViewMonth(p?.month ?? refDate.getMonth());
    }
  }

  function updatePopoverPosition() {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    if (window.innerWidth <= 540) {
      setPos({ top: 0, left: 0, isSheet: true });
      return;
    }
    const rect = el.getBoundingClientRect();
    const popWidth = mode === 'time' ? 240 : 296;
    const popHeight = mode === 'datetime' ? 375 : mode === 'date' ? 320 : 260;
    let left = rect.left;
    if (left + popWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - popWidth - 12);
    }
    let top = rect.bottom + 6;
    if (top + popHeight > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popHeight - 6);
    }
    setPos({ top, left, isSheet: false });
  }

  const handleToggle = () => {
    if (!open) {
      const freshNow = new Date();
      setNowMs(freshNow.getTime());
      syncViewFromValue(freshNow);
      updatePopoverPosition();
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return undefined;

    function handleOutside(e) {
      if (
        popoverRef.current?.contains(e.target) ||
        triggerRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    }
    function handleKey(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    function handleReposition() {
      const el = triggerRef.current;
      if (!el || typeof window === 'undefined') return;
      if (window.innerWidth <= 540) {
        setPos({ top: 0, left: 0, isSheet: true });
        return;
      }
      const rect = el.getBoundingClientRect();
      const popWidth = mode === 'time' ? 240 : 296;
      const popHeight = mode === 'datetime' ? 375 : mode === 'date' ? 320 : 260;
      let left = rect.left;
      if (left + popWidth > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - popWidth - 12);
      }
      let top = rect.bottom + 6;
      if (top + popHeight > window.innerHeight - 12) {
        top = Math.max(12, rect.top - popHeight - 6);
      }
      setPos({ top, left, isSheet: false });
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, mode]);

  const yearOptions = useMemo(() => {
    const cy = now.getFullYear();
    const minY = disablePast ? cy : 1970;
    const maxY = cy + 12;
    const list = [];
    if (disablePast) {
      for (let y = minY; y <= maxY; y += 1) list.push(y);
    } else {
      for (let y = maxY; y >= minY; y -= 1) list.push(y);
    }
    return list;
  }, [disablePast, now]);

  function canGoPrevMonth() {
    if (!disablePast) return viewYear > 1970 || viewMonth > 0;
    return viewYear > todayObj.year || (viewYear === todayObj.year && viewMonth > todayObj.month);
  }

  function stepMonth(delta) {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    if (disablePast && (y < todayObj.year || (y === todayObj.year && m < todayObj.month))) {
      return;
    }
    if (!disablePast && y < 1970) return;
    setViewYear(y);
    setViewMonth(m);
  }

  function emitDateTime(y, m, d, hour, minute) {
    const formatted = `${y}-${pad2(m + 1)}-${pad2(d)}T${pad2(hour)}:${pad2(minute)}`;
    onChange?.(formatted);
  }

  function handleDayClick(day) {
    const cell = { year: viewYear, month: viewMonth, day };
    if (disablePast && compareYMD(cell, todayObj) < 0) return;

    if (mode === 'date') {
      onChange?.(`${cell.year}-${pad2(cell.month + 1)}-${pad2(cell.day)}`);
      setOpen(false);
      return;
    }

    if (mode === 'datetime') {
      let nextHour = selectedDate ? selectedTime.hour : 9;
      let nextMinute = selectedDate ? selectedTime.minute : 0;

      const isTodayCell = compareYMD(cell, todayObj) === 0;
      if (disablePast && isTodayCell) {
        const chosenMs = new Date(cell.year, cell.month, cell.day, nextHour, nextMinute).getTime();
        if (chosenMs <= nowMs) {
          const smart = getSmartFutureDefaultTime(now);
          nextHour = smart.hour;
          nextMinute = smart.minute;
        }
      }
      emitDateTime(cell.year, cell.month, cell.day, nextHour, nextMinute);
    }
  }

  function handleTimeChange(nextHour, nextMinute) {
    if (mode === 'time') {
      onChange?.(`${pad2(nextHour)}:${pad2(nextMinute)}`);
      return;
    }
    if (mode === 'datetime') {
      const targetDate = selectedDate || todayObj;
      const y = targetDate.year;
      const m = targetDate.month;
      const d = targetDate.day;
      if (disablePast && compareYMD({ year: y, month: m, day: d }, todayObj) === 0) {
        const dt = new Date(y, m, d, nextHour, nextMinute);
        if (dt.getTime() <= nowMs) {
          return;
        }
      }
      emitDateTime(y, m, d, nextHour, nextMinute);
    }
  }

  function handleSelectToday() {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    if (mode === 'date') {
      onChange?.(`${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`);
      setOpen(false);
    } else if (mode === 'datetime') {
      const smart = disablePast ? getSmartFutureDefaultTime(now) : { hour: now.getHours(), minute: now.getMinutes() };
      emitDateTime(now.getFullYear(), now.getMonth(), now.getDate(), smart.hour, smart.minute);
    }
  }

  function handleSelectTomorrow() {
    const tom = new Date(nowMs + 86400000);
    setViewYear(tom.getFullYear());
    setViewMonth(tom.getMonth());
    if (mode === 'date') {
      onChange?.(`${tom.getFullYear()}-${pad2(tom.getMonth() + 1)}-${pad2(tom.getDate())}`);
      setOpen(false);
    } else if (mode === 'datetime') {
      emitDateTime(tom.getFullYear(), tom.getMonth(), tom.getDate(), 9, 0);
    }
  }

  const daysInViewMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDayOffset = getFirstDayOfMonth(viewYear, viewMonth);
  const isTodaySelectedInDatetime =
    mode === 'datetime' &&
    disablePast &&
    selectedDate &&
    compareYMD(selectedDate, todayObj) === 0;

  const isSelectedDateTimeInPast =
    Boolean(disablePast && mode === 'datetime' && selectedDate) &&
    new Date(
      selectedDate.year,
      selectedDate.month,
      selectedDate.day,
      selectedTime.hour,
      selectedTime.minute
    ).getTime() <= nowMs;

  return (
    <div className={`themed-picker ${className}`.trim()}>
      <div className="themed-picker-control">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          className={`themed-picker-trigger ${!value ? 'placeholder' : ''}`}
          onClick={handleToggle}
          aria-expanded={open}
          aria-label={ariaLabel || placeholder}
        >
          <span className="themed-picker-value-text">
            {formatTriggerLabel(mode, value, placeholder)}
          </span>
        </button>

        {clearable && value && (
          <button
            type="button"
            className="themed-picker-clear"
            onClick={(e) => {
              e.stopPropagation();
              onChange?.('');
            }}
            aria-label="Clear"
            title="Clear"
          >
            <CloseIcon size={12} />
          </button>
        )}

        <button
          type="button"
          className="themed-picker-icon-btn"
          onClick={handleToggle}
          aria-label={mode === 'time' ? 'Open time selector' : 'Open date selector'}
        >
          {mode === 'time' ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <polyline points="12 7 12 12 15.5 14" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          )}
        </button>
      </div>

      {open && (
        <>
          {pos.isSheet && <div className="themed-picker-backdrop" onClick={() => setOpen(false)} />}
          <div
            ref={popoverRef}
            className={`themed-picker-popover ${pos.isSheet ? 'sheet' : ''}`}
            style={pos.isSheet ? undefined : { top: pos.top, left: pos.left }}
            role="dialog"
            aria-modal="false"
            aria-label={ariaLabel || placeholder}
          >
            {(mode === 'date' || mode === 'datetime') && (
              <>
                <div className="themed-picker-nav">
                  <button
                    type="button"
                    className="themed-picker-nav-btn"
                    onClick={() => stepMonth(-1)}
                    disabled={!canGoPrevMonth()}
                    aria-label="Previous month"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
                  </button>

                  <div className="themed-picker-ym">
                    <select
                      value={viewMonth}
                      onChange={(e) => {
                        const nm = Number(e.target.value);
                        if (disablePast && viewYear === todayObj.year && nm < todayObj.month) return;
                        setViewMonth(nm);
                      }}
                      aria-label="Month"
                    >
                      {MONTHS.map((mName, idx) => {
                        const monthDisabled =
                          disablePast && viewYear === todayObj.year && idx < todayObj.month;
                        return (
                          <option key={mName} value={idx} disabled={monthDisabled}>
                            {MONTH_ABBR[idx]}
                          </option>
                        );
                      })}
                    </select>
                    <select
                      value={viewYear}
                      onChange={(e) => {
                        const ny = Number(e.target.value);
                        setViewYear(ny);
                        if (disablePast && ny === todayObj.year && viewMonth < todayObj.month) {
                          setViewMonth(todayObj.month);
                        }
                      }}
                      aria-label="Year"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className="themed-picker-nav-btn"
                    onClick={() => stepMonth(1)}
                    aria-label="Next month"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
                  </button>
                </div>

                <div className="themed-picker-weekdays">
                  {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
                </div>

                <div className="themed-picker-days">
                  {Array.from({ length: firstDayOffset }, (_, i) => (
                    <span key={`empty-${i}`} className="themed-picker-day-spacer" />
                  ))}
                  {Array.from({ length: daysInViewMonth }, (_, i) => {
                    const d = i + 1;
                    const cell = { year: viewYear, month: viewMonth, day: d };
                    const isPast = disablePast && compareYMD(cell, todayObj) < 0;
                    const isToday = compareYMD(cell, todayObj) === 0;
                    const isSelected = Boolean(selectedDate && compareYMD(cell, selectedDate) === 0);

                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={isPast}
                        className={`themed-picker-day ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${isPast ? 'disabled' : ''}`}
                        onClick={() => handleDayClick(d)}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {mode === 'month' && (
              <>
                <div className="themed-picker-nav">
                  <button
                    type="button"
                    className="themed-picker-nav-btn"
                    onClick={() => setViewYear((y) => Math.max(1970, y - 1))}
                    disabled={viewYear <= 1970}
                    aria-label="Previous year"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
                  </button>
                  <select
                    className="themed-picker-single-year"
                    value={viewYear}
                    onChange={(e) => setViewYear(Number(e.target.value))}
                    aria-label="Year"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="themed-picker-nav-btn"
                    onClick={() => setViewYear((y) => y + 1)}
                    aria-label="Next year"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
                  </button>
                </div>

                <div className="themed-picker-months">
                  {MONTH_ABBR.map((abbr, idx) => {
                    const isSelected = Boolean(
                      selectedMonth && selectedMonth.year === viewYear && selectedMonth.month === idx
                    );
                    return (
                      <button
                        key={abbr}
                        type="button"
                        className={`themed-picker-month-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          onChange?.(`${viewYear}-${pad2(idx + 1)}`);
                          setOpen(false);
                        }}
                      >
                        {abbr}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {(mode === 'datetime' || mode === 'time') && (
              <div className="themed-picker-time-row">
                <span className="themed-picker-time-label">Time</span>
                <div className="themed-picker-time-selects">
                  <select
                    value={selectedTime.hour}
                    onChange={(e) => handleTimeChange(Number(e.target.value), selectedTime.minute)}
                    aria-label="Hour"
                  >
                    {Array.from({ length: 24 }, (_, h) => {
                      const dis = isTodaySelectedInDatetime && h < now.getHours();
                      return (
                        <option key={h} value={h} disabled={dis}>
                          {pad2(h)}
                        </option>
                      );
                    })}
                  </select>
                  <span className="themed-picker-time-colon">:</span>
                  <select
                    value={selectedTime.minute}
                    onChange={(e) => handleTimeChange(selectedTime.hour, Number(e.target.value))}
                    aria-label="Minute"
                  >
                    {Array.from({ length: 60 }, (_, m) => {
                      const dis =
                        isTodaySelectedInDatetime &&
                        selectedTime.hour === now.getHours() &&
                        m <= now.getMinutes();
                      return (
                        <option key={m} value={m} disabled={dis}>
                          {pad2(m)}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            )}

            {isSelectedDateTimeInPast && (
              <p className="themed-picker-warn">Choose a time in the future.</p>
            )}

            <div className="themed-picker-footer">
              <div className="themed-picker-shortcuts">
                {mode === 'date' && !disablePast && (
                  <button type="button" className="themed-picker-chip" onClick={handleSelectToday}>
                    Today
                  </button>
                )}
                {mode === 'datetime' && (
                  <button type="button" className="themed-picker-chip" onClick={handleSelectTomorrow}>
                    Tomorrow 09:00
                  </button>
                )}
                {clearable && value && (
                  <button
                    type="button"
                    className="themed-picker-chip"
                    onClick={() => {
                      onChange?.('');
                      setOpen(false);
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn btn-primary themed-picker-done"
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
