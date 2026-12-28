// Deterministic stopwords for English, Telugu script, and romanized Telugu (Tenglish).
// Kept strictly rule-based and local with zero external datasets or models.

export const ENGLISH_STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'so', 'yet', 'for', 'of', 'in', 'on', 'at', 'to',
  'from', 'by', 'with', 'about', 'against', 'between', 'into', 'through', 'during', 'before',
  'after', 'above', 'below', 'up', 'down', 'out', 'off', 'over', 'under', 'again', 'further',
  'then', 'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each',
  'few', 'more', 'most', 'other', 'another', 'some', 'such', 'no', 'not', 'only', 'own', 'same',
  'than', 'too', 'very', 'just', 'can', 'could', 'will', 'would', 'shall', 'should', 'may',
  'might', 'must', 'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'having', 'do', 'does', 'did', 'doing', 'done', 'i', 'me', 'my', 'myself', 'we', 'us', 'our',
  'ours', 'ourselves', 'you', 'your', 'yours', 'yourself', 'he', 'him', 'his', 'himself', 'she',
  'her', 'hers', 'herself', 'it', 'its', 'itself', 'they', 'them', 'their', 'theirs', 'what',
  'which', 'who', 'whom', 'whose', 'this', 'that', 'these', 'those', 'if', 'else', 'because',
  'as', 'until', 'while', 'since', 'though', 'although', 'unless', 'whether', 'however',
  'anyway', 'still', 'even', 'also', 'already', 'always', 'never', 'ever', 'often', 'sometimes',
  'almost', 'maybe', 'probably', 'actually', 'basically', 'literally', 'really', 'pretty',
  'quite', 'rather', 'totally', 'kind', 'sort', 'lot', 'lots', 'much', 'many', 'bit', 'little',
  'thing', 'things', 'something', 'anything', 'nothing', 'everything', 'someone', 'anyone',
  'everyone', 'nobody', 'got', 'get', 'gets', 'getting', 'go', 'goes', 'going', 'gone', 'went',
  'come', 'comes', 'coming', 'came', 'make', 'makes', 'made', 'take', 'takes', 'took', 'put',
  'keep', 'kept', 'sat', 'sit', 'let', 'say', 'says', 'said', 'tell', 'told', 'ask', 'asked',
  'try', 'tried', 'see', 'saw', 'seen', 'look', 'looked', 'find', 'found', 'give', 'gave',
  'want', 'wanted', 'need', 'needed', 'know', 'knew', 'think', 'thought', 'feel', 'felt',
  'like', 'liked', 'yes', 'yeah', 'yep', 'yup', 'nope', 'ok', 'okay', 'oh', 'uh', 'um', 'hmm',
  'well', 'now', 'back', 'way', 'day', 'days', 'today', 'yesterday', 'tomorrow', 'time', 'times',
  'first', 'last', 'next', 'one', 'two', 'three', 'half', 'whole', 'big', 'good', 'bad',
  'idk', 'btw', 'tbh', 'imo', 'ngl', 'etc', 'ig', 'ofc', 'cuz', 'cos', 'bc', 'rn', 'fr', 'af',
  'lol', 'lmao', 'haha', 'hehe', 'wtf', 'omg', 'hi', 'hey', 'hello', 'bye', 'dont', 'didnt',
  'doesnt', 'cant', 'wont', 'isnt', 'wasnt', 'werent', 'arent', 'havent', 'hasnt', 'hadnt',
  'im', 'ive', 'ill', 'id', 'youre', 'youve', 'thats', 'whats', 'heres', 'theres', 'lets',
  'able', 'around', 'away', 'called', 'ended', 'finally', 'happened', 'hour', 'hours', 'min',
  'mins', 'minute', 'minutes', 'part', 'place', 'right', 'left', 'sure', 'stuff', 'used', 'using',
  'within', 'without', 'whole', 'yeah', 'start', 'started', 'woke', 'ate', 'eat', 'slept',
  'chatted', 'chat', 'scrolled', 'scroll', 'spent', 'spend', 'roamed', 'roam', 'met', 'stay',
  'stayed', 'ready', 'tried', 'trying', 'kept', 'nothing', 'everyone', 'people', 'ppl',
  'finished', 'finish', 'changed', 'watched', 'watch', 'bought', 'buy', 'played', 'play',
  'opened', 'open', 'closed', 'close', 'heard', 'hear', 'turned', 'turn', 'moved', 'move',
  'worked', 'work', 'fixed', 'fix', 'wrote', 'write', 'read', 'talked', 'talk', 'sat',
  'fuck', 'fucking', 'fkng', 'fkers', 'shit', 'damn', 'bloody', 'hell', 'bro', 'dude',
]);

// Common Telugu script stopwords (pronouns, postpositions, demonstratives, auxiliaries).
export const TELUGU_SCRIPT_STOPWORDS = new Set([
  'నేను', 'నాకు', 'నా', 'నన్ను', 'నువ్వు', 'నీవు', 'నీకు', 'నీ', 'నిన్ను',
  'మేము', 'మనం', 'మాకు', 'మా', 'మన', 'మనకు', 'అతను', 'అతడు', 'అతని', 'అతనికి',
  'ఆమె', 'ఆమెకు', 'వాళ్లు', 'వారు', 'వారి', 'వారికి', 'అందరూ', 'అందరికీ',
  'ఇది', 'అది', 'ఇవి', 'అవి', 'ఇక్కడ', 'అక్కడ', 'ఎక్కడ', 'ఎప్పుడు', 'ఎందుకు',
  'ఎలా', 'ఏమి', 'ఏం', 'ఏమిటి', 'ఏదో', 'ఎవరో', 'ఎవరు', 'ఏవి',
  'ఇంకా', 'అంతే', 'కూడా', 'కానీ', 'అయితే', 'లేదా', 'మరి', 'మరియు', 'అని',
  'చాలా', 'కొంచెం', 'బాగా', 'కొద్దిగా', 'ఒక', 'రెండు', 'మూడు', 'కొన్ని', 'అన్నీ', 'మొత్తం',
  'అసలు', 'అలా', 'ఇలా', 'అప్పుడు', 'ఇప్పుడు', 'తర్వాత', 'తరువాత', 'ముందు', 'లోపల', 'బయట',
  'దగ్గర', 'పక్కన', 'మీద', 'కింద', 'వెనుక', 'మధ్య', 'వరకు', 'నుండి', 'నుంచి', 'కోసం',
  'గురించి', 'వల్ల', 'ద్వారా', 'తో', 'లో', 'కి', 'కు', 'గా', 'నే', 'యే',
  'ఉంది', 'ఉన్నాయి', 'ఉన్నాను', 'ఉన్నాం', 'ఉన్నాడు', 'ఉన్నది', 'ఉండేది', 'ఉంటుంది',
  'లేదు', 'లేవు', 'లేను', 'లేం', 'కాదు', 'కదా', 'అవును', 'సరే', 'అయింది', 'అయ్యాయి', 'అయ్యాను',
  'చేసి', 'చేసాను', 'చేసాం', 'చేశాను', 'చేశాం', 'చేయలేదు', 'చేయాలి', 'చేశారు',
  'వెళ్ళాను', 'వెళ్ళాం', 'వెళ్లాను', 'వెళ్లాం', 'వచ్చాను', 'వచ్చాడు', 'వచ్చింది', 'వచ్చాం',
  'చెప్పాడు', 'చెప్పింది', 'చెప్పాను', 'చూసాను', 'చూశాను', 'చూసి', 'తిన్నాను', 'తినలేదు',
  'పెట్టాను', 'తీసుకున్నాను', 'తీసుకొని', 'అడిగాను', 'పడ్డాను', 'పడుకున్నాను',
  'ఈరోజు', 'ఈ రోజు', 'నిన్న', 'రేపు', 'రోజంతా', 'రోజు', 'కాసేపు', 'ఒక్కసారి', 'మళ్లీ', 'మళ్ళీ',
  'ఇంటికి', 'ఇంట్లో', 'వచ్చాక', 'వెళ్ళాక', 'కొన్నాను', 'కొన్నాం', 'చదివాను', 'తాగుతూ', 'తింటూ',
  'అనిపించింది', 'అనిపించాయి', 'కలిశాను', 'తిరిగాను', 'చేశాక', 'వచ్చిన', 'వెళ్ళిన', 'చెప్పిన',
  'ఉండడం', 'ఉన్నప్పుడు', 'ప్రశాంతంగా', 'ఆనందంగా', 'బాగుంది', 'బాగున్నాయి',
]);

// Romanized Telugu (Tenglish) fillers, pronouns, auxiliaries, and common diary connectors.
export const TENGLISH_STOPWORDS = new Set([
  'nenu', 'nen', 'naa', 'na', 'naaku', 'naak', 'naku', 'nannu', 'nuvvu', 'nuv', 'nee', 'neeku',
  'memu', 'manam', 'maaku', 'manaku', 'vaadu', 'vadu', 'vaalu', 'vallu', 'aadu', 'aame', 'tana',
  'tanu', 'adi', 'idi', 'avi', 'ivi', 'akkada', 'ikkada', 'ekkada', 'eppudu', 'appudu', 'ippudu',
  'enduku', 'ela', 'emi', 'em', 'enti', 'entoo', 'ento', 'emaina', 'edoti', 'edo', 'evari',
  'evaru', 'evi', 'evevi', 'evevo', 'inka', 'anthe', 'anthey', 'kuda', 'kani', 'kaani', 'ayite',
  'aithe', 'led', 'ledu', 'lev', 'levu', 'le', 'lekapothe', 'mari', 'chala', 'chaala', 'konchem',
  'kunchm', 'baga', 'baaga', 'undi', 'unna', 'unnam', 'unnai', 'unnanu', 'unnaru', 'undhi',
  'avvale', 'avvaledu', 'avtado', 'avtadi', 'ayyindi', 'aindi', 'aipoindi', 'aipoyindi', 'aipoidn',
  'aipoidni', 'kaadu', 'kadu', 'ani', 'ante', 'antey', 'anta', 'antunna', 'anukunna', 'anukuntunna',
  'ala', 'ila', 'oka', 'okati', 'konni', 'anni', 'motham', 'morham', 'asalu', 'asal', 'assal',
  'assalu', 'asla', 'thokka', 'ponle', 'issok', 'sare', 'ha', 'hmm', 'mm', 'ya', 'ye', 'ayyo',
  'abbo', 'velli', 'vella', 'vellam', 'vellipoya', 'vellipoyam', 'vellipo', 'veldam', 'vellali',
  'vachindi', 'vachesai', 'vachai', 'vacha', 'vachesariki', 'vachadu', 'ra', 'raa', 'raale',
  'rale', 'raledu', 'chesa', 'chesi', 'cheyale', 'cheyaledu', 'cheyali', 'cheyaku', 'chesaru',
  'cheskunna', 'chesukoni', 'chesthunna', 'chestunna', 'cheppale', 'cheppakunda', 'cheppa',
  'chusa', 'chusi', 'chudle', 'chuddam', 'chuskunna', 'thinesi', 'thinale', 'thinna', 'petti',
  'petta', 'pettesa', 'pettinchukunna', 'theesa', 'thesa', 'theeseyali', 'teskella',
  'teskellamante', 'teskellipoyam', 'teskuni', 'teskunnam', 'theskunna', 'lecha', 'legale',
  'padukunna', 'padukuntunna', 'undadam', 'undi', 'kurchunna', 'nunchunna', 'thiriga', 'tiriga',
  'tirigam', 'tirigesi', 'tudicha', 'sardhukunna', 'kalisi', 'dorakale', 'vadhilesa', 'vadhilesi',
  'apudu', 'appude', 'eppuduuu', 'eroju', 'eeroju', 'ninna', 'repu', 'rojantha', 'roju', 'kasepu',
  'daggaraki', 'daggara', 'pakka', 'pakkane', 'mundu', 'mundhu', 'venaka', 'venakki', 'lopala',
  'lopaliki', 'baita', 'baitiki', 'meeda', 'meedha', 'kindha', 'kinda', 'gurinchi', 'kosam',
  'valla', 'nunchi', 'nundi', 'ki', 'ku', 'lo', 'tho', 'ga', 'ey', 'ai', 'ni', 'dhi', 'di',
  'okkadne', 'okkadine', 'andari', 'andarini', 'malli', 'mallii', 'ayya', 'ayyam', 'evadu',
  'evariki', 'ekkado', 'akkade', 'ikkade', 'indaka', 'manchi', 'thappakunda', 'entha', 'enthala',
  'anthala', 'pedda', 'chinna', 'kotha', 'paatha', 'intha', 'anthamandi', 'kadalale',
  'thelele', 'thelekunda', 'telusu', 'undali', 'ayina', 'aina', 'kavali', 'kavalani', 'vaddhu',
  'vaddu', 'aapesi', 'adigi', 'ichina', 'ichi', 'ochindi', 'ochai', 'ochadu', 'velthunna',
  'ekkuva', 'ekkuve', 'thakkuva', 'emaindiiiiii', 'emaindi', 'indulo', 'akkada', 'dhaniki',
  'diniki', 'veedu', 'veellu', 'vadu', 'mama', 'anna', 'akka', 'mami', 'ammaki', 'naa', 'nee',
  'tammudni', 'dabba', 'self', 'sodhi', 'anipichihi', 'anipinchindi', 'estundiiii', 'estundi',
  'eskovalo', 'esesi', 'eskuni', 'pettina', 'chese', 'chuse', 'vellaka', 'vacchaka', 'bale',
  'dini', 'kani', 'loni', 'lonchi', 'unchesta', 'vachesa', 'kuda', 'smthing', 'smthng',
  'intiki', 'intlo', 'tagi', 'thaagi', 'thagi', 'tini', 'thinni', 'chadiva', 'chaduvukunna',
  'konna', 'konnam', 'cheyadam', 'velladam', 'ravadam', 'undadam', 'avvadam', 'degree',
]);

// Observed time-of-day words used only when actually present in the entry.
export const TIME_OF_DAY_TERMS = new Set([
  'morning', 'afternoon', 'evening', 'night', 'midnight', 'dawn', 'dusk', 'sunrise', 'sunset',
  'ఉదయం', 'మధ్యాహ్నం', 'సాయంత్రం', 'రాత్రి', 'అర్ధరాత్రి',
]);

// Generic filler phrases rejected as standalone titles.
export const GENERIC_TITLES = new Set([
  'my day', 'random thoughts', 'another day', 'life update', 'daily journal', 'daily entry',
  'diary entry', 'untitled', 'today', 'quick note', 'quick thoughts', 'journal', 'notes',
  'my diary', 'lazy entry', 'nothing much', 'just thoughts', 'some thoughts',
]);

// Date-month names excluded from keyword ranking (since date_tag already holds the entry date).
export const DATE_WORDS = new Set([
  'january', 'jan', 'february', 'feb', 'march', 'mar', 'april', 'apr', 'may', 'june', 'jun',
  'july', 'jul', 'august', 'aug', 'september', 'sep', 'sept', 'october', 'oct', 'november',
  'nov', 'december', 'dec', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
  'sunday', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun',
  'జనవరి', 'ఫిబ్రవరి', 'మార్చి', 'ఏప్రిల్', 'మే', 'జూన్', 'జులై', 'ఆగస్టు',
  'సెప్టెంబర్', 'అక్టోబర్', 'నవంబర్', 'డిసెంబర్',
]);

// Common adjectives safe for reflective framing (only used when actually present in the entry).
export const MOOD_TONE_WORDS = new Set([
  'quiet', 'calm', 'loud', 'busy', 'slow', 'long', 'short', 'cold', 'warm', 'rainy',
  'late', 'early', 'lazy', 'tired', 'dizzy', 'peaceful', 'chaotic', 'crowded', 'empty',
  'weird', 'funny', 'cute', 'beautiful', 'heavy', 'bright', 'dark', 'silent', 'fresh',
  'నిశ్శబ్ద', 'ప్రశాంత', 'చల్లని', 'అలసిపోయిన', 'సంతోషం', 'అందమైన',
]);

// Small dictionary of known acronyms/brands to keep nicely cased when extracted.
export const KNOWN_DISPLAY_CASE = {
  arkive: 'arKive',
  api: 'API',
  cpu: 'CPU',
  gpu: 'GPU',
  ml: 'ML',
  sql: 'SQL',
  css: 'CSS',
  html: 'HTML',
  js: 'JS',
  pdf: 'PDF',
  ui: 'UI',
  ux: 'UX',
  dj: 'DJ',
  ac: 'AC',
  tv: 'TV',
  id: 'ID',
  cb: 'CB',
  rc: 'RC',
  ict: 'ICT',
  crl: 'CRL',
  og: 'OG',
  yt: 'YouTube',
  clg: 'College',
  proj: 'Project',
  projs: 'Projects',
  pics: 'Photos',
  pic: 'Photo',
  vids: 'Videos',
  vid: 'Video',
  mv: 'Movie',
  audi: 'Auditorium',
};

export function isStopword(normalizedToken) {
  if (!normalizedToken) return true;
  if (ENGLISH_STOPWORDS.has(normalizedToken)) return true;
  if (TELUGU_SCRIPT_STOPWORDS.has(normalizedToken)) return true;
  if (TENGLISH_STOPWORDS.has(normalizedToken)) return true;
  if (DATE_WORDS.has(normalizedToken)) return true;
  return false;
}
