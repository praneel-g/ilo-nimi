# ilo nimi pi sitelen pona

A tool for writing names in [sitelen pona](https://sona.pona.la/wiki/sitelen_pona), the main non-Latin script for toki pona. Enter a name that fits [toki pona phonotactics](https://sona.pona.la/wiki/Phonotactics) and it lists every way to spell it out with glyphs in a cartouche, rendered in the linja laso font.

## How it works

Each word is split into morae: a vowel with its onset consonant if it has one, or a syllable-final *n*. For example, kijetesantakalu becomes ki je te sa n ta ka lu. A glyph can stand for the beginning of its word, and the marks after it show how much:

- no mark: just the first letter (pakala → p)
- one dot per extra mora (pakala. → pa, pakala.. → paka)
- a colon: the whole word (pakala: → pakala)

The "Allow nimi ku suli / ku lili" options add the essential and inessential words from *Toki Pona Dictionary* (2021) to the words from *Toki Pona: The Language of Good*.

## Running

It's a static site. Serve the repo root locally (e.g. `python3 -m http.server`), or publish it with GitHub Pages (Settings → Pages → Deploy from a branch → `main`, `/ (root)`).

Word lists live in `nimi/*.txt` (`pu`, `ku suli`, `ku lili`), taken from the [Under-ConScript Unicode Registry](https://www.kreativekorp.com/ucsur/charts/sitelen.html). Only words in that registry are included.
