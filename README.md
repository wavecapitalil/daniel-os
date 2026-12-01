# daniel-os

Daniel's personal life-operating dashboard: projects, tasks, research status, session notes. Single source of truth for all AI chats and workflows.

## אבטיפוס מקומי

לוח בעברית עם ארבעה מדורים וחיפוש. אין אינטגרציות, חשבונות, מידע אישי לדוגמה או סנכרון בין שיחות. כל המדורים מתחילים ריקים.

מתיקיית הריפו, הפעילו:

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

פתחו את [הלוח המקומי](http://127.0.0.1:8765/). השרת מקשיב רק במחשב שלכם. לא פורסם אתר.

## מקור הנתונים

`data/dashboard.json` הוא מקור האמת של האבטיפוס. הקריאה מתבצעת בכל טעינת דף, והלוח עצמו לא משנה את הקובץ. המבנה הוא גרסה 1: ארבע רשימות בשם `projects`, `tasks`, `research`, `sessions`. כל רשומה כוללת `id` ייחודי, `title`, ולפי הצורך `status` ו־`detail` כמחרוזות. ערכי ההדגמה ותוצאות החיפוש אינם מסונכרנים אוטומטית עם מערכות אחרות. אין להכניס לקובץ סיסמאות, מפתחות או מידע אישי שלא רוצים לשמור בהיסטוריית Git.

בדיקות מודל: `node --test model.test.mjs`.

## שיחה אחת: GPT, Claude, Gemini

להדגמה ללא מפתחות, פתחו את `chat.html` בדפדפן, או הפעילו את השרת המקומי עם Node.js 22 ומעלה:

```sh
node server.mjs
```

כתובת: http://127.0.0.1:8765/chat . ברירת המחדל היא תשובות מדומות, ללא שום פנייה לספק. ההדגמה מזכירה את ההודעה הקודמת כדי להמחיש מעבר מודל באותו שרשור. עד 200 הודעות וטאב בחירת המודל נשמרים בדפדפן בלבד; אין סנכרון או הצפנת היסטוריה. שמירה בקובץ HTML תלויה בתמיכת הדפדפן ב-`localStorage` עבור `file:`; בדפדפן שחוסם זאת, השרת המקומי מספק מקור קבוע. החלפת מודל לא משנה את ההודעות הקודמות.

### חיבור ספק ניסיוני, כבוי כברירת מחדל

אין מפתחות בריפו או בדפדפן. רק אם רוצים להפעיל ספק אמיתי, מגדירים בתהליך השרת `DANIEL_OS_ENABLE_LIVE=1` ולכל ספק שרוצים להשתמש בו גם מפתח וגם מזהה מודל מהחשבון:

| ספק | מפתח (משתנה סביבה) | מזהה מודל (משתנה סביבה) |
| --- | --- | --- |
| GPT | `OPENAI_API_KEY` | `OPENAI_CHAT_MODEL` |
| Claude | `ANTHROPIC_API_KEY` | `ANTHROPIC_CHAT_MODEL` |
| Gemini | `GEMINI_API_KEY` | `GEMINI_CHAT_MODEL` |

יש לבחור "חיבור ספק מקומי" ולאשר ידנית כל שליחה. רק הספק הנבחר מקבל חלון הקשר (עד 24 הודעות ועד 24,000 תווים, כולל ההודעה הנוכחית ותשובות קודמות). הספק יחיל מדיניות נתונים וחיוב משלו; אל תשלחו מידע רגיש. הודעות אינן נשמרות בצד השרת. השרת מיועד למחשב אישי, אינו מערכת הרשאות למשתמשים מרובים, ואין לחשוף או לפרוס אותו. לא בוצעו קריאות אמיתיות במסגרת הבדיקות. מיפוי הבקשות של הספקים נבדק מול תשובות מדומות: `node --test model.test.mjs providers.test.mjs`.

מסמכים רשמיים: [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create), [Anthropic Messages](https://platform.claude.com/docs/en/api/messages), [Gemini generateContent](https://ai.google.dev/api/generate-content).

## היומן שלי היום: Google Calendar (קריאה בלבד)

זהו חיבור אופציונלי ליישום מקומי בלבד. הוא משתמש ב־Supabase Auth כדי לאמת את בעל החשבון, ולא שומר אירועים ב־Supabase. אין יצירה/עריכה/מחיקה ביומן, גישת שירות למסד, סריקה של יומנים אחרים, אחסון אירועים בדפדפן, או העברה למודלי AI. שרת Node 22+ מאזין ל־127.0.0.1 בלבד. אין לפרוס או להעביר את הפורט לציבור.

### הגדרה חד־פעמית

1. בפרויקט Supabase **ייעודי** שהבעלים מבקש להגדיר, צור ידנית משתמש Auth אחד עם אימייל מאומת וסיסמה ייחודית. השאר הרשמה עצמית ואנונימית כבויות. רשום במנהל סודות את URL מסוג `https://<ref>.supabase.co`, מפתח Publishable (לא Service Role), UUID והאימייל המדויק. הקוד מאמת את Access Token מול Auth ובודק UUID ואימייל בכל בקשה. אין צורך בטבלאות או במיגרציה.
2. בפרויקט Google Cloud **ייעודי**, הפעל Google Calendar API והגדר OAuth Client מסוג Web application. אשר URI מדויק `http://127.0.0.1:8765/api/calendar/callback` והוסף את החשבון הנבחר כ־Test user אם המסך במצב External / Testing. Scope יחיד ומוגבל: `https://www.googleapis.com/auth/calendar.events.owned.readonly`. הקוד עצמו קורא רק ל־`primary/events`. בדוק בחלון ההסכמה שזה החשבון שמחזיק את היומן הראשי הרצוי; בזרימה זו Google ו־Supabase הם חשבונות נפרדים מבחינה טכנית.
3. ספק לתהליך בלבד את משתני הסביבה הבאים. לא לפתוח אותם בדפדפן ולא להכניס ל־Git. צור מפתח הצפנה אקראי בן 32 בתים, למשל `openssl rand -hex 32`, ושמור אותו במנהל סודות. התיקייה כברירת מחדל היא `~/.daniel-os-private`. אם מגדירים מסלול חלופי, שים אותו מחוץ לריפו, בתיקייה פרטית בהרשאות 0700. הקובץ המוצפן דורש 0600. המפתח ונתוני האימות אינם נשמרים בקוד.
   
   `DANIEL_OS_CALENDAR=1`, `DOS_SUPABASE_URL`, `DOS_SUPABASE_PUBLISHABLE_KEY`, `DOS_OWNER_ID`, `DOS_OWNER_EMAIL`, `DOS_GOOGLE_CLIENT_ID`, `DOS_GOOGLE_CLIENT_SECRET`, `DOS_GOOGLE_VAULT_KEY`, `DOS_PRIVATE_DIR` (אופציונלי).
4. הרץ `node server.mjs`; פתח רק `http://127.0.0.1:8765/calendar`. התחבר ב־Daniel OS, לחץ על חיבור Google ובחר ידנית את החשבון. ההתחברות המקומית פגה לאחר עד שעה או הפעלה מחדש של השרת. הרשאת Google נשמרת מוצפנת מקומית ותלויה במדיניות Google; ב־External/Testing, הרשאת הרענון ל־Calendar צפויה לפוג כעבור שבעה ימים. אפשר להתחבר מחדש כשהממשק מציג שההרשאה פגה. יציאה מ־Daniel OS לא שוללת את הרשאת Google; את השלילה מבצעים בהגדרות חשבון Google.

העמוד קורא אירועים ליום הנוכחי ב־Asia/Jerusalem בפתיחה, מדי כשלוש דקות בחזית ובחצות ישראל. הוא מציג כותרת, שעות, מיקום וקישור Google כשקיימים, ומסמן ימים שלמים, מופעים חוזרים וחפיפה בין אירועים מתוזמנים. ביטולים לא מוצגים. אם יש כשל, לא מוצגים אירועים ישנים כאילו היו עדכניים.

בדיקות מבודדות: `node --test calendar.test.mjs`. הבדיקות משתמשות בנתונים מדומים בלבד; לא בוצעו הסכמה או קריאות Google/Supabase לחשבון אמיתי.

[Supabase Auth getUser](https://supabase.com/docs/reference/javascript/auth-getuser) · [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server) · [Calendar scopes](https://developers.google.com/workspace/calendar/api/auth) · [Google Events list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)
