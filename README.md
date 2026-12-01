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
