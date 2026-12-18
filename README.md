# AstroDnevnik — Dnevnik i planer astrofotografije

Jednostavna veb aplikacija bez eksternih biblioteka namenjena amaterima astronomima za planiranje i praćenje sesija astrofotografije, korišćene opreme, ekspozicija i atmosferskih uslova. Na osnovu unetog datuma i vremena aplikacija matematički računa fazu Meseca i dinamički generiše odgovarajući SVG prikaz.

## Funkcionalnosti

- **Planer i dnevnik sesija (CRUD):** Unos, izmena, promena statusa (`Planirano` / `Završeno`) i brisanje sesija snimanja (datum, lokalno vreme, objekat/meta, tip objekta, lokacija).
- **Podržani tipovi objekata:** Duboko nebo (DSO), Planete / Mesec, Širokougaono / Mlečni put, Sunce (sa filterom) i Ostalo.
- **Evidencija opreme:** Teleskop / objektiv, žižna daljina (`mm`), svetlosna jačina (`f`-broj), kamera / senzor, montaža / praćenje i filter.
- **Ekspozicije i integracija:** Unos trajanja ekspozicije (`s`), broja frejmova, ISO / Gain vrednosti i kalibracionih frejmova (dark / flat / bias), uz automatski prikaz ukupnog vremena integracije (`broj frejmova × ekspozicija`).
- **Atmosferski uslovi:** Bortle klasa svetlosnog zagađenja (1–9), seeing (1–5), transparentnost (1–5), oblačnost (`%`), temperatura (`°C`) i slobodne beleške.
- **Dinamički SVG prikaz Meseca:** Izračunavanje starosti, naziva faze, procenta osvetljenosti, dana do mladog i punog Meseca, uz preporuku za tip snimanja.
- **Statistika, pretraga i filteri:** Pregled ukupnog broja sesija, broja planiranih/završenih sesija, ukupne integracije završenih sesija i prosečnog Bortle-a, plus pretraga i filtriranje po statusu i tipu objekta.
- **Crveni noćni režim:** Tamnocrvena tema (`night-vision`) za očuvanje adaptacije oka na mrak prilikom terenskog rada.
- **Izvoz podataka:** Preuzimanje celog dnevnika u **CSV** (UTF-8 sa BOM) ili **JSON** formatu.
- **Responzivan interfejs:** Prilagođen za desktop i mobilne ekrane.

## Struktura projekta

```text
astro-dnevnik/
├── index.html   # Struktura stranice, forma za unos, panel za Mesec i lista sesija
├── style.css    # Stilovi, responzivni raspored i crveni noćni režim
└── script.js    # Proračun mesečevih mena, SVG generator, localStorage i izvoz
```

## Pokretanje

Aplikacija nema build korak ni zavisnosti (`npm` nije potreban).

1. Kloniraj repozitorijum ili preuzmi fajlove:
   ```bash
   git clone [https://github.com/startkodon/astro-dnevnik.git](https://github.com/startkodon/astro-dnevnik.git)
   cd astro-dnevnik
   ```
2. Otvori `index.html` direktno u bilo kom modernom veb pregledaču.

Pri prvom otvaranju aplikacija automatski dodaje dve primerne sesije (`M31 Galaksija Andromeda` i `Krater Tycho i Plato`) koje možeš slobodno izmeniti ili obrisati.

## Kako radi proračun faze Meseca i SVG prikaz

### Matematički model (`calculateMoonPhase`)

Za prosleđeni lokalni datum i vreme računa se broj dana protekao od referentnog mladog Meseca (`6. januar 2000. u 18:14 UTC`):

- Srednja dužina sinodičkog meseca: `29.53058867` dana.
- Starost Meseca dobija se kao pozitivan ostatak pri deljenju sa dužinom sinodičkog meseca (radi i za datume pre 2000. godine).
- Normalizovana faza:
- 
`p = starost / 29.53058867` (u intervalu `[0, 1)`)

gde je `0` mlad Mesec, `0.25` prva četvrt, `0.5` pun Mesec, a `0.75` poslednja četvrt.
- Procenat osvetljenosti:

`k = (1 − cos(2πp)) / 2` (za procenat pomnoži sa `100`)

Na osnovu osvetljenosti aplikacija prikazuje preporuku za snimanje:

| Osvetljenost | Preporuka |
| :--- | :--- |
| `≤ 15%` | Tamno nebo: galaksije, tamne magline, Mlečni put i LRGB snimanje |
| `15% – 45%` | Galaksije i refleksione magline dok je Mesec nisko ili ispod horizonta |
| `45% – 75%` | Uskopojasni filteri (H-alpha / O-III / S-II), zvezdana jata ili terminator Meseca |
| `> 75%` | Planete, lunarna astrofotografija i jak uskopojasni rad dalje od Meseca |

> **Napomena:** Zbog ekscentričnosti Mesečeve orbite stvarna dužina sinodičkog meseca varira, pa ovaj proračun predstavlja približnu procenu namenjenu planiranju, a ne zamenu za precizne efemeride.

### Dinamički SVG (`buildMoonSvg`)

Prikaz je prilagođen **severnoj hemisferi**: desna polovina diska je osvetljena dok Mesec raste (`p ≤ 0,5`), a leva dok opada (`p > 0,5`). Linija razgraničenja svetlosti i tame (terminator) crta se pomoću SVG eliptičnog luka čija je horizontalna poluosa:

`rₓ = |cos(2πp)| · r`

Svaka instanca (glavni panel i umanjeni prikaz na karticama sesija) dobija jedinstvene ID-jeve za `<clipPath>` i `<radialGradient>`, pa se na stranici može istovremeno prikazivati više različitih faza bez konflikta.

## Čuvanje i izvoz podataka

Svi podaci se čuvaju lokalno u pregledaču putem `localStorage` pod sledećim ključevima:

- `astrodnevnik_sessions_v1` — niz sačuvanih sesija
- `astrodnevnik_seeded_v1` — oznaka da su početne primerne sesije već učitane
- `astrodnevnik_night_mode_v1` — stanje crvenog noćnog režima (`1` / `0`)

U zaglavlju se nalaze dugmad **Izvezi CSV** (sa izračunatom integracijom i fazom Meseca za svaku sesiju) i **Izvezi JSON** za pravljenje rezervne kopije ili dalju obradu.

## Tehnologije

- HTML5
- CSS3 (CSS promenljive, Grid, Flexbox, `@media` upiti)
- Vanilla JavaScript (ES6+)
- Inline SVG
- Web Storage API (`localStorage`)
