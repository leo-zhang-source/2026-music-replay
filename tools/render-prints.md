# Rendering the genre sleeve prints

The prints in `public/genre-art/` are drawn by `src/genre-print.js` and rendered once to files, so the page never runs that code.
To render one again (after editing its maker), start the dev server and, in the browser's console on the page:

```js
const { drawGenrePrint } = await import('/src/genre-print.js');
const c = Object.assign(document.createElement('canvas'), { width: 960, height: 960 });
drawGenrePrint(c, 5);   // 0 Alternative … 7 Orchestral
open(c.toDataURL('image/png'));   // save it, then convert to WebP at quality 82
```
