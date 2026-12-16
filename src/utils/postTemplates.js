export const BUILTIN_TEMPLATES = [
  {
    id: 'builtin-morning',
    name: 'Morning Pages',
    subtitle: 'Clear the mind before the day begins',
    mood: 'calm',
    body:
      '<p><strong>How I slept &amp; feel right now:</strong> </p>' +
      '<p><strong>3 priorities for today:</strong></p>' +
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Priority 1</p></div></li><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Priority 2</p></div></li><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Priority 3</p></div></li></ul>' +
      '<p><strong>One intention to carry forward:</strong> </p>',
  },
  {
    id: 'builtin-evening',
    name: 'Evening Reflection',
    subtitle: 'What happened, what mattered, what I learned',
    mood: 'reflective',
    body:
      '<p><strong>Best moment of the day:</strong> </p>' +
      '<p><strong>Challenge or friction:</strong> </p>' +
      '<p><strong>One thing I would do differently:</strong> </p>' +
      '<p><strong>Closing thought:</strong> </p>',
  },
  {
    id: 'builtin-gratitude',
    name: 'Daily Gratitude',
    subtitle: 'Three good things worth noticing',
    mood: 'grateful',
    body:
      '<p><strong>Three things I appreciate today:</strong></p>' +
      '<ol><li><p></p></li><li><p></p></li><li><p></p></li></ol>' +
      '<p><strong>Someone who helped or brightened my day:</strong> </p>',
  },
  {
    id: 'builtin-weekly',
    name: 'Weekly Review',
    subtitle: 'Wins, lessons, and next week focus',
    mood: 'reflective',
    body:
      '<h3>Highlights &amp; Wins</h3><p></p>' +
      '<h3>Lessons Learned</h3><p></p>' +
      '<h3>Focus for Next Week</h3>' +
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Key goal</p></div></li></ul>',
  },
];
