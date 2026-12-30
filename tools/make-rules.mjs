// Writes the rules as a page of their own, rules.html, from js/rules.js. Run it again after changing the rules or the numbers.
import { writeFileSync } from 'node:fs';
import { rulesHtml } from '../js/rules.js';
import { freshSettings, GAME_NAME, GAME_SUBTITLE } from '../js/settings.js';
const out = process.argv[2] ?? new URL('../rules.html', import.meta.url).pathname;
writeFileSync(out, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${GAME_NAME}: how to play</title>
<meta name="claude:search" content="The illustrated rulebook for ${GAME_NAME}: ${GAME_SUBTITLE}, a board game about racing to the poles. It follows one trip in order: at home, setting sail, on the ice and coming home, with a map, cards, icons and a worked example for each action. Also called the rules or how to play.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Barlow:wght@400;600;700&family=Libre+Caslon+Text:ital,wght@0,400;1,400&display=swap">
<link rel="stylesheet" href="css/app.css">
<link rel="stylesheet" href="css/rules.css">
<style>html,body{height:auto}body{background:#fff}html{scroll-behavior:smooth}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}</style>
</head>
<body>
${rulesHtml(freshSettings())}
<script>
// Marks the section you are reading in the bar at the top.
{
  const bar = document.querySelector('.rl-nav'), links = [...bar.querySelectorAll('a')], parts = links.map((a) => document.querySelector(a.getAttribute('href')));
  let was = null;
  const mark = () => {
    const i = Math.max(0, parts.findLastIndex((s) => s.getBoundingClientRect().top < 140));
    if (links[i] === was) return;
    was?.removeAttribute('aria-current'); was = links[i]; was.setAttribute('aria-current', 'true');
    bar.scrollTo({ left: was.offsetLeft - bar.clientWidth / 2 + was.offsetWidth / 2 });
  };
  addEventListener('scroll', mark, { passive: true }); mark();
}
</script>
</body>
</html>
`);
