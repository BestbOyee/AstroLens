# Equipment catalog sources and provenance (Phase D)

`data/equipmentCatalog.ts` ships **45 curated catalog records**:

| Category | Records | What is included |
| --- | --- | --- |
| Telescopes | 10 | Achromatic and apochromatic refractors, Newtonians, Dobsonians, Schmidt-Cassegrain, Maksutov-Cassegrain, Ritchey-Chrétien, a Petzval flat-field refractor |
| Eyepieces | 8 | Plössls, wide-angle, ultra-wide-angle, long eye relief, a zoom eyepiece |
| Barlow lenses | 3 | 2× and 2.5× units |
| Reducers / flatteners | 2 | One Schmidt-Cassegrain reducer-corrector, one ED-refractor reducer-corrector |
| Filters | 7 | UHC, OIII, H-beta, broadband light pollution, neutral density, luminance |
| Cameras | 5 | Cooled and uncooled astronomy cameras, one DSLR, one mirrorless camera |
| Mounts | 5 | German equatorial GoTo mounts, an alt-azimuth GoTo mount, a star tracker |
| Binoculars | 3 | Porro-prism binoculars |
| Accessories | 2 | A finderscope and a reflex sight |

No entry has a price. Prices change and the project has no maintainable price
source, so the field does not exist rather than going stale.

## Method

1. Only established products with published specifications are listed.
2. Each value is the manufacturer's figure for that exact product, in canonical
   units: millimetres, degrees, kilograms, grams, micrometres.
3. A value that could not be stated confidently for the product is **left out**.
   No entry has a guessed weight, transmittance, bandpass, or field stop. The
   interface omits a missing row instead of showing a default.
4. Every record carries `source.name`, `verification`, and, where a caveat
   exists, `source.note`. `verification: "manufacturer-listed"` means the values
   are transcribed manufacturer specifications. **Nothing in this build was
   re-fetched from the live product page**, so no record claims independent
   verification. `verification` also supports `"third-party"`, `"unverified"`,
   and `"user-entered"`; user-entered values are tagged that way in the personal
   collection and never presented as manufacturer data.
5. Nothing was scraped. Descriptions are short original sentences, not copied
   marketing copy.
6. Derived values are never stored: focal ratio is focal length ÷ aperture,
   magnification is telescope focal length × Barlow factor ÷ eyepiece focal
   length, true field is the usual apparent-field ÷ magnification
   approximation, exit pupil is aperture ÷ magnification, and imaging field and
   image scale come from the sensor size and effective focal length. The
   interface marks derived values.

## Known limits to verify before trusting a number

- **All 45 records need a human check against the manufacturer page.** Fields
  most worth checking first: eyepiece eye relief, binocular field of view,
  mount payloads, coating strings, and any weight.
- `televue-ethos-13` has a dual 1.25/2-inch barrel; the 1.25-inch size is
  recorded so a 1.25-inch focuser is not falsely rejected. The note on the
  record says so.
- `skywatcher-reducer-085-ed` is listed for specific Sky-Watcher refractors, so
  it deliberately has no general design-compatibility list; compatibility
  reports as unknown rather than claiming a fit.
- `gso-rc-6` records aperture and focal length only. Its focuser and weight are
  not recorded, so combinations with it report unknown until a user adds those
  values to their personal copy.
- Payload capacity is the manufacturer's figure. Compatibility never treats it
  as a guarantee of imaging performance; a load inside capacity reports at most
  "possible, with unknowns".

## Adding a record

Append an entry to `data/equipmentCatalog.ts` with a stable `manufacturer-model`
id, canonical units, `source.name` naming the document, and the correct
`verification` value. Do not hand-edit values from memory: read the
manufacturer page, and set `source.url` and `source.retrieved` while you do.
`lib/equipmentCatalog.test.ts` checks every shipped record for internal
consistency (units, ranges, sensor-size agreement).
