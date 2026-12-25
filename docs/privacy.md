# Privacy

The site counts usage with [GoatCounter](https://www.goatcounter.com/), so we can see which
searches find nothing and add what's missing. It sends the page path, title and referrer on each
page view, plus two kinds of named event from the catalog: a search that found no results (the
query, lowercased and cut to 40 characters) and the set of filters used. The counter sets no cookies,
uses no local storage and has no identifiers, and its script is served from this site. The site
itself keeps your shortlist, theme and view choice in your browser's local storage and sends them
nowhere. Nothing is sent when the browser has Do Not Track or Global Privacy Control turned on, or when the site runs
locally. Repeat views within a few hours are counted once; GoatCounter does that on its server
without cookies. The [usage stats](https://tmhs.goatcounter.com/) are public. The code is
[`site/public/count.js`](../site/public/count.js).
