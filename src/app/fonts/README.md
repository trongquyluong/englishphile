# Englishphile Serif

The editorial font is an adapted build of [Adobe Source Serif 4, release 4.005R](https://github.com/adobe-fonts/source-serif/tree/4.005R), based on `WOFF2/VAR/SourceSerif4Variable-Roman.ttf.woff2`. It is renamed in accordance with the [SIL Open Font License](OFL.md) and served locally through Next.js.

The WOFF2 retains the Latin and Vietnamese alphabets, combining marks, common punctuation and currency, and the original OpenType layout features. It uses a fixed optical size of 20 with a variable weight from 400 to 700.

To regenerate the asset with FontTools, subset the upstream WOFF2 with `--layout-features='*'` and the Unicode ranges below. Instance `opsz=20 wght=400:700` and keep the output in WOFF2 format. Update the family, full name, unique ID, PostScript name and variation PostScript prefix to use Englishphile Serif (PostScript `EnglishphileSerif`).

```text
U+0020-024F,U+0250-02FF,U+0300-036F,U+1E00-1EFF,U+2000-206F,U+2070-209F,
U+20A0-20CF,U+2113,U+2122,U+2126,U+212E,U+2190-2199,U+2212,U+2215,U+FEFF,U+FFFD
```
