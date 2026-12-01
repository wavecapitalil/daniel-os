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
