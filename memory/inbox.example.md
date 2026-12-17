# תיבת דואר מקומית

העתק את הקובץ הזה אל `memory/inbox.local.md`, או שמור JSON בשם `local-inbox.json`.
שני הנתיבים ב-`.gitignore`. אפשר גם לטעון קובץ כזה ממסך הבית.
הדפדפן קורא את הקובץ אצלו ולא שולח אותו לשום שרת.
אין לשמור דואר אמיתי בריפו הציבורי, ואין להכניס דואר אמיתי ל-`data.js`.

Copy this file to `memory/inbox.local.md`, or save the JSON shape as `local-inbox.json`.
Both paths are gitignored. The Home view can also read a local file in the browser.
That read stays on the machine. Do not commit real mail, and do not commit a `data.js` that contains it.

The keys below are the format. Every value here is a placeholder, not a message.

## Actionable

### example-reply

- from: EXAMPLE SENDER
- subject: EXAMPLE SUBJECT
- urgency: high
- age: 1d
- summary: Format sample only. Replace every field.

## Newsletters

### example-letter

- publication: EXAMPLE PUBLICATION
- title: EXAMPLE HEADLINE
- takeaway: First format sample.
- takeaway: Second format sample.

`urgency` is `high`, `medium`, or `low`. `age` is whatever short tag you write (`1d`, `3h`). Up to two `takeaway` lines are shown. A single `takeaways` line may separate points with ` || `.

## JSON

A `.json` file for the browser button uses the same fields:

```json
{
  "actionable": [
    {
      "from": "EXAMPLE SENDER",
      "subject": "EXAMPLE SUBJECT",
      "urgency": "high",
      "age": "1d",
      "summary": "Format sample only. Replace every field."
    }
  ],
  "newsletters": [
    {
      "publication": "EXAMPLE PUBLICATION",
      "title": "EXAMPLE HEADLINE",
      "takeaways": ["First format sample.", "Second format sample."]
    }
  ]
}
```
