// Deterministic stopwords, edge-word guards, and display-casing maps for English,
// Telugu script, and romanized Telugu (Tenglish).
// Strictly rule-based and local: zero external datasets, APIs, or models.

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
  'as', 'until', 'till', 'while', 'since', 'though', 'although', 'unless', 'whether', 'however',
  'anyway', 'still', 'even', 'also', 'already', 'always', 'never', 'ever', 'often', 'sometimes',
  'usually', 'almost', 'nearly', 'barely', 'hardly', 'maybe', 'perhaps', 'probably', 'actually',
  'basically', 'literally', 'really', 'pretty', 'quite', 'rather', 'totally', 'completely',
  'honestly', 'finally', 'anyways', 'mostly', 'simply', 'directly', 'straight', 'instead',
  'afterward', 'afterwards', 'meanwhile', 'otherwise', 'besides', 'across', 'along', 'around',
  'near', 'far', 'behind', 'beside', 'beyond', 'among', 'within', 'without', 'inside', 'outside',
  'toward', 'towards', 'throughout', 'despite', 'except', 'upon', 'onto', 'via', 'per',
  'kind', 'sort', 'lot', 'lots', 'much', 'many', 'bit', 'little', 'half', 'full', 'whole',
  'every', 'several', 'enough', 'less', 'least', 'together', 'alone', 'back', 'away', 'later',
  'soon', 'early', 'late', 'long', 'short', 'big', 'good', 'bad', 'great', 'nice', 'fine',
  'well', 'now', 'way', 'day', 'days', 'today', 'yesterday', 'tomorrow', 'tonight', 'time',
  'times', 'first', 'last', 'next', 'one', 'two', 'three', 'four', 'five', 'six', 'seven',
  'eight', 'nine', 'ten', 'twenty', 'thirty', 'forty', 'fifty', 'hundred',
  'thing', 'things', 'something', 'anything', 'nothing', 'everything', 'someone', 'anyone',
  'everyone', 'nobody', 'people', 'ppl', 'stuff', 'part', 'place', 'right', 'left', 'sure',
  'got', 'get', 'gets', 'getting', 'go', 'goes', 'going', 'gone', 'went', 'come', 'comes',
  'coming', 'came', 'make', 'makes', 'made', 'making', 'take', 'takes', 'took', 'taking',
  'put', 'puts', 'putting', 'keep', 'kept', 'keeping', 'sat', 'sit', 'sitting', 'let', 'lets',
  'say', 'says', 'said', 'saying', 'tell', 'told', 'ask', 'asked', 'asking', 'try', 'tried',
  'trying', 'see', 'saw', 'seen', 'look', 'looked', 'looking', 'find', 'found', 'give', 'gave',
  'want', 'wanted', 'need', 'needed', 'know', 'knew', 'think', 'thought', 'feel', 'felt',
  'feeling', 'like', 'liked', 'seem', 'seemed', 'believe', 'believed', 'remember', 'remembered',
  'yes', 'yeah', 'yep', 'yup', 'nope', 'ok', 'okay', 'oh', 'uh', 'um', 'hmm', 'hey', 'hi',
  'hello', 'bye', 'idk', 'btw', 'tbh', 'imo', 'ngl', 'etc', 'ig', 'ofc', 'cuz', 'cos', 'bc',
  'rn', 'fr', 'af', 'lol', 'lmao', 'haha', 'hehe', 'wtf', 'omg',
  'dont', 'didnt', 'doesnt', 'cant', 'wont', 'isnt', 'wasnt', 'werent', 'arent', 'havent',
  'hasnt', 'hadnt', 'couldnt', 'wouldnt', 'shouldnt', 'im', 'ive', 'ill', 'id', 'youre',
  'youve', 'youll', 'youd', 'hes', 'shes', 'its', 'were', 'weve', 'well', 'theyre', 'theyve',
  'thats', 'whats', 'heres', 'theres', 'whos', 'wheres',
  'able', 'called', 'ended', 'happened', 'turned', 'stayed', 'started', 'start', 'woke',
  'ate', 'eat', 'slept', 'chatted', 'chat', 'scrolled', 'scroll', 'spent', 'spend', 'roamed',
  'roam', 'met', 'ready', 'used', 'using', 'finished', 'finish', 'changed', 'watched', 'watch',
  'bought', 'buy', 'played', 'play', 'opened', 'open', 'closed', 'close', 'heard', 'hear',
  'moved', 'move', 'worked', 'work', 'fixed', 'fix', 'wrote', 'write', 'read', 'talked', 'talk',
  'drove', 'drive', 'driving', 'laughed', 'laugh', 'laughing', 'pulled', 'pulling', 'washed',
  'covered', 'dropping', 'dropped', 'checking', 'checked', 'rewriting', 'rewrote', 'saying',
  'wasted', 'waste', 'submit', 'submitted', 'listened', 'listening', 'paused',
  'hour', 'hours', 'min', 'mins', 'minute', 'minutes', 'sec', 'secs',
  'fuck', 'fucking', 'fkng', 'fkers', 'shit', 'damn', 'bloody', 'hell', 'bro', 'dude',
]);

// Prepositions and light connectors allowed *inside* natural multi-word spans
// (e.g. "Walk Along the Pier", "Coffee After Class", "Sitting by the Window"),
// while strictly forbidden at the start or end of a title.
export const SPAN_CONNECTORS = new Set([
  'of', 'in', 'on', 'at', 'to', 'for', 'with', 'from', 'by', 'about', 'after', 'before',
  'along', 'near', 'during', 'under', 'over', 'into', 'between', 'without', 'through',
  'around', 'across', 'behind', 'beyond', 'the', 'a', 'an', 'and',
]);

// Weak gerunds/participles/adjectives/verbs that read poorly as standalone 1-word titles
// or as the trailing word of a noun phrase.
export const WEAK_TITLE_HEADS = new Set([
  'checked', 'checking', 'covered', 'dropped', 'dropping', 'early', 'late', 'long', 'short',
  'quiet', 'loud', 'warm', 'cold', 'slow', 'busy', 'weird', 'funny', 'heavy', 'bright', 'dark',
  'tired', 'exhausted', 'reopened', 'left', 'right', 'straight', 'whole', 'tiny', 'huge',
  'stable', 'extra', 'final', 'normal', 'weird', 'basic', 'clean', 'quick', 'calm', 'peace',
  'hurt', 'better', 'worse', 'strong', 'weak', 'alone', 'awake', 'asleep', 'stuck', 'lost',
  'done', 'gone', 'past', 'real', 'true', 'false', 'hard', 'soft', 'easy', 'tough', 'rough',
  'fresh', 'empty', 'full', 'open', 'closed', 'free', 'cool', 'sweet', 'deep', 'high', 'low',
  'old', 'new', 'young', 'wild', 'mild', 'safe', 'fair', 'sure', 'glad', 'sad', 'mad', 'bad',
  'good', 'nice', 'fine', 'busy', 'lazy', 'crazy', 'dizzy', 'sleepy', 'angry', 'happy', 'sorry',
]);

// Common Telugu script stopwords (pronouns, postpositions, demonstratives, auxiliaries, verbs).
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
  'వెళ్ళాను', 'వెళ్ళాం', 'వెళ్లాను', 'వెళ్లాం', 'వెళ్ళి', 'వెళ్లి', 'వచ్చాను', 'వచ్చాడు',
  'వచ్చింది', 'వచ్చాం', 'చెప్పాడు', 'చెప్పింది', 'చెప్పాను', 'చూసాను', 'చూశాను', 'చూసి',
  'తిన్నాను', 'తినలేదు', 'పెట్టాను', 'తీసుకున్నాను', 'తీసుకొని', 'అడిగాను', 'పడ్డాను',
  'పడుకున్నాను', 'కూర్చుని', 'కూర్చున్నాను', 'రాసుకున్నాను', 'రాశాను', 'రాసాను', 'చదువుకున్నాను',
  'ఈరోజు', 'ఈ రోజు', 'నిన్న', 'రేపు', 'రోజంతా', 'రోజు', 'కాసేపు', 'ఒక్కసారి', 'మళ్లీ', 'మళ్ళీ',
  'ఇంటికి', 'ఇంట్లో', 'వచ్చాక', 'వెళ్ళాక', 'కొన్నాను', 'కొన్నాం', 'చదివాను', 'తాగుతూ', 'తింటూ',
  'అనిపించింది', 'అనిపించాయి', 'కలిశాను', 'తిరిగాను', 'చేశాక', 'వచ్చిన', 'వెళ్ళిన', 'చెప్పిన',
  'ఉండడం', 'ఉన్నప్పుడు', 'ప్రశాంతంగా', 'ఆనందంగా', 'బాగుంది', 'బాగున్నాయి', 'అందంగా',
]);

// Romanized Telugu (Tenglish) fillers, pronouns, auxiliaries, verbs, and connectors.
export const TENGLISH_STOPWORDS = new Set([
  'nenu', 'nen', 'naa', 'na', 'naaku', 'naak', 'naku', 'nannu', 'nuvvu', 'nuv', 'nee', 'neeku',
  'memu', 'manam', 'maaku', 'manaku', 'vaadu', 'vadu', 'vaalu', 'vallu', 'aadu', 'aame', 'tana',
  'tanu', 'adi', 'idi', 'avi', 'ivi', 'akkada', 'ikkada', 'ekkada', 'eppudu', 'appudu', 'ippudu',
  'enduku', 'ela', 'emi', 'em', 'enti', 'entoo', 'ento', 'emaina', 'edoti', 'edo', 'evari',
  'evaru', 'evi', 'evevi', 'evevo', 'inka', 'anthe', 'anthey', 'kuda', 'kooda', 'kani', 'kaani',
  'ayite', 'aithe', 'ayithe', 'led', 'ledu', 'lev', 'levu', 'le', 'lekapothe', 'mari', 'chala',
  'chaala', 'konchem', 'kunchm', 'baga', 'baaga', 'bagundi', 'baagundi', 'bagundhi', 'baagundhi',
  'undi', 'unna', 'unnam', 'unnai', 'unnanu', 'unnaru', 'undhi', 'avvale', 'avvaledu', 'avtado',
  'avtadi', 'ayyindi', 'aindi', 'aipoindi', 'aipoyindi', 'aipoidn', 'aipoidni', 'kaadu', 'kadu',
  'ani', 'ante', 'antey', 'anta', 'antunna', 'anukunna', 'anukunnam', 'anukuntunna',
  'ala', 'ila', 'oka', 'okati', 'rendu', 'moodu', 'konni', 'anni', 'motham', 'morham', 'asalu',
  'asal', 'assal', 'assalu', 'asla', 'thokka', 'ponle', 'issok', 'sare', 'ha', 'hmm', 'mm',
  'ya', 'ye', 'ayyo', 'abbo', 'taruvatha', 'tarvata', 'tharuvatha', 'madhyahnam', 'madhyanam',
  'sayantram', 'saayantram', 'udayam', 'ratri', 'raatri', 'ardham', 'ardam', 'kaale', 'kaledu',
  'kaledhu', 'cheyyalo', 'cheyalo', 'cheyyali', 'cheyali', 'cheyyadam', 'cheyadam',
  'velli', 'vella', 'vellam', 'vellanu', 'vellipoya', 'vellipoyam', 'vellipo', 'veldam', 'vellali',
  'velthunna', 'veltunna', 'vachindi', 'vachesai', 'vachai', 'vacha', 'vacham', 'vachanu',
  'vaccha', 'vaccham', 'vacchindi', 'vachesariki', 'vachadu', 'vachesa', 'ochindi', 'ochai',
  'ochadu', 'ra', 'raa', 'raale', 'rale', 'raledu', 'chesa', 'chesam', 'chesanu', 'chesi',
  'cheyale', 'cheyaledu', 'cheyaku', 'chesaru', 'chesesa', 'chesesam', 'cheskunna', 'chesukoni',
  'chesthunna', 'chestunna', 'cheppale', 'cheppakunda', 'cheppa', 'cheppanu', 'cheppam',
  'chusa', 'chusam', 'chusanu', 'chusi', 'chudle', 'chuddam', 'chuskunna', 'chusthunna',
  'chustunna', 'thinesi', 'thinale', 'thinna', 'thinnam', 'thinnanu', 'tini', 'thinni',
  'petti', 'petta', 'pettanu', 'pettam', 'pettesa', 'pettinchukunna', 'theesa', 'thesa',
  'theesam', 'theeseyali', 'teskella', 'teskellamante', 'teskellipoyam', 'teskuni', 'teskunnam',
  'theskunna', 'teskunna', 'lecha', 'legale', 'padukunna', 'padukuntunna', 'undadam',
  'kurchunna', 'kurchuni', 'kurchunnanu', 'nunchunna', 'thiriga', 'tiriga', 'tirigam', 'tirigesi',
  'tudicha', 'sardhukunna', 'kalisi', 'kalisa', 'kalisam', 'kalisanu', 'dorakale', 'vadhilesa',
  'vadhilesi', 'apudu', 'appude', 'eppuduuu', 'eroju', 'eeroju', 'ninna', 'repu', 'rojantha',
  'roju', 'kasepu', 'daggaraki', 'daggara', 'pakka', 'pakkana', 'pakkane', 'mundu', 'mundhu',
  'venaka', 'venakki', 'lopala', 'lopaliki', 'baita', 'baitiki', 'meeda', 'meedha', 'kindha',
  'kinda', 'gurinchi', 'kosam', 'valla', 'nunchi', 'nundi', 'ki', 'ku', 'lo', 'tho', 'ga',
  'ey', 'ai', 'ni', 'dhi', 'di', 'okkadne', 'okkadine', 'andari', 'andarini', 'malli', 'mallii',
  'ayya', 'ayyam', 'evadu', 'evariki', 'ekkado', 'akkade', 'ikkade', 'indaka', 'manchi',
  'thappakunda', 'entha', 'enthala', 'anthala', 'pedda', 'chinna', 'kotha', 'paatha', 'intha',
  'anthamandi', 'kadalale', 'thelele', 'thelekunda', 'telusu', 'undali', 'ayina', 'aina',
  'kavali', 'kavalani', 'vaddhu', 'vaddu', 'aapesi', 'adigi', 'adiga', 'adigam', 'ichina',
  'ichi', 'ichanu', 'icham', 'ekkuva', 'ekkuve', 'thakkuva', 'emaindi', 'indulo', 'dhaniki',
  'diniki', 'veedu', 'veellu', 'mama', 'mami', 'ammaki', 'dabba', 'self', 'sodhi',
  'anipichihi', 'anipinchindi', 'anipichindi', 'estundi', 'eskovalo', 'esesi', 'eskuni',
  'pettina', 'chese', 'chuse', 'vellaka', 'vacchaka', 'bale', 'dini', 'loni', 'lonchi',
  'unchesta', 'smthing', 'smthng', 'intiki', 'intlo', 'tagi', 'thaagi', 'thagi', 'taagi',
  'taaganu', 'taagam', 'chadiva', 'chaduvukunna', 'chaduvukunnanu', 'rasukunna', 'rasukunnanu',
  'raasukunnanu', 'raasanu', 'rasanu', 'matladi', 'matladanu', 'matladam', 'matladuthunna',
  'konna', 'konnam', 'konnanu', 'cheyadam', 'velladam', 'ravadam', 'avvadam', 'degree',
  'kaabatti', 'kabatti', 'endukante', 'vesanu', 'vesam', 'vesa', 'chesthu', 'chestu', 'taaguthu',
]);

// High-confidence inflected Tenglish verb suffixes (safe against English words).
const TENGLISH_VERB_SUFFIX_RE =
  /(?:thunna|tunna|thunnanu|tunnanu|thundi|tundi|thundhi|tundhi|kunnanu|kunnam|poyanu|poyam|poyindi|poindi|chesa|chesam|chesanu|chesesa|chesesam|aledu|aledhu|eyyalo|ayyalo|inchindi|unnanu|unnaru|unnai|avtundi|avtadi|avtado|aipoyindi|aipoindi|ayyindi|anipinchindi|anipichindi|anukunna|anukunnam|vellanu|vellam|vellipoya|vachanu|vacham|vachindi|vacchindi|chusanu|chusam|taaganu|taagam|thinnanu|thinnam|matladanu|matladam|kalisanu|kalisam|konnanu|konnam|cheppanu|cheppam|ichanu|icham|pettanu|pettam|pettesa|rasukunnanu|raasukunnanu|kurchuni|kurchunna)$/;

// High-confidence inflected Telugu script verb endings (length >= 4 avoids short nouns).
const TELUGU_VERB_SUFFIX_RE =
  /(?:ాను|ాము|ారు|ాక|కుని|కొని|ున్నాను|ున్నాం|ున్నాయి|తున్నాను|తున్నా|తోంది|తుంది|తారు|తాను|తాం|ేసాను|ేసి|ేసాం|కూడదు|వద్దు|లేదు|లేను|లేవు)$/;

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

// Common descriptive tone words (paired only when adjacent or in the same clause).
export const MOOD_TONE_WORDS = new Set([
  'quiet', 'calm', 'loud', 'busy', 'slow', 'long', 'short', 'cold', 'warm', 'rainy',
  'late', 'early', 'lazy', 'tired', 'dizzy', 'peaceful', 'chaotic', 'crowded', 'empty',
  'weird', 'funny', 'cute', 'beautiful', 'heavy', 'bright', 'dark', 'silent', 'fresh',
  'నిశ్శబ్ద', 'ప్రశాంత', 'చల్లని', 'అలసిపోయిన', 'సంతోషం', 'అందమైన',
]);

// Known acronyms, tech words, and clean expansions for readable titles.
export const KNOWN_DISPLAY_CASE = {
  arkive: 'arKive',
  api: 'API',
  apk: 'APK',
  cli: 'CLI',
  cpu: 'CPU',
  css: 'CSS',
  diy: 'DIY',
  dns: 'DNS',
  faq: 'FAQ',
  git: 'Git',
  github: 'GitHub',
  gps: 'GPS',
  gpu: 'GPU',
  html: 'HTML',
  http: 'HTTP',
  https: 'HTTPS',
  id: 'ID',
  ios: 'iOS',
  js: 'JS',
  json: 'JSON',
  llm: 'LLM',
  ml: 'ML',
  os: 'OS',
  otp: 'OTP',
  pdf: 'PDF',
  pwa: 'PWA',
  ram: 'RAM',
  sql: 'SQL',
  ssd: 'SSD',
  tv: 'TV',
  ui: 'UI',
  url: 'URL',
  usb: 'USB',
  ux: 'UX',
  vpn: 'VPN',
  wifi: 'Wi-Fi',
  'wi-fi': 'Wi-Fi',
  ac: 'AC',
  dj: 'DJ',
  og: 'OG',
  yt: 'YouTube',
  youtube: 'YouTube',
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

export function isTenglishOrTeluguVerb(normalizedToken) {
  if (!normalizedToken) return false;
  if (/[\u0C00-\u0C7F]/.test(normalizedToken)) {
    return normalizedToken.length >= 4 && TELUGU_VERB_SUFFIX_RE.test(normalizedToken);
  }
  if (/^[a-z]{5,}$/.test(normalizedToken)) {
    return TENGLISH_VERB_SUFFIX_RE.test(normalizedToken);
  }
  return false;
}

export function isStopword(normalizedToken) {
  if (!normalizedToken) return true;
  if (ENGLISH_STOPWORDS.has(normalizedToken)) return true;
  if (TELUGU_SCRIPT_STOPWORDS.has(normalizedToken)) return true;
  if (TENGLISH_STOPWORDS.has(normalizedToken)) return true;
  if (DATE_WORDS.has(normalizedToken)) return true;
  if (isTenglishOrTeluguVerb(normalizedToken)) return true;
  return false;
}

export function isSpanConnector(normalizedToken) {
  return SPAN_CONNECTORS.has(normalizedToken);
}

export function isWeakTitleHead(normalizedToken) {
  if (!normalizedToken) return true;
  if (WEAK_TITLE_HEADS.has(normalizedToken)) return true;
  // Common adverbs like "honestly", "slowly", "finally" make awkward standalone/edge titles
  if (/^[a-z]{5,}ly$/.test(normalizedToken) && !/^(?:family|belly|jelly|rally|reply|supply|assembly|ally|monopoly|butterfly|dragonfly|firefly)$/.test(normalizedToken)) {
    return true;
  }
  return false;
}
