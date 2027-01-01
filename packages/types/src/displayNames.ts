/** The catalogue is stored in capitals: these keep their own case once it is turned into text. */
const WORDS = new Map(
  [
    ..."3D 4K BD CCTV CD CPU DHL DPD DVD GLS GPS GPU HDD HDMI LED NAS PC RAM SSD TNT TV TWS UPS USB VTT".split(
      " ",
    ),
    "Bluetooth",
    "Ethernet",
    "FedEx",
    "GoPro",
    "iPad",
    "iPhone",
    "M.2",
    "microSD",
  ].map((word) => [word.toLowerCase(), word]),
)

/**
 * "USB-C", "VITAMINE C": a letter alone is a name. A, D, I, L, O, U, X and Y stay in lowercase,
 * as in "D'ENCRE" or "10 X 20", even when they name something: "TAILLE L" gives "Taille l".
 */
const LETTER_NAMES = /^[bcefghjkmnpqrstuvwz]$/

const LINKING_WORDS = new Set(["d", "de", "des", "du", "et", "la", "les"])

/** Territories are stored without their accents nor their article. */
const PLACES = new Map([["REUNION", "La Réunion"]])

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** A text that already has lowercase letters was not written by the catalogue. */
const isInCapitals = (name: string) => name === name.toUpperCase()

/** "CÂBLE USB / HDMI" → "Câble USB / HDMI". Only the case changes, so the API still finds it. */
export function formatName(name: string): string {
  if (!isInCapitals(name)) return name
  return name.toLowerCase().replace(/[\p{L}\d]+(?:\.\d+)?/gu, (word, offset) => {
    if (LETTER_NAMES.test(word)) return word.toUpperCase()
    // A listed word keeps its own case, even first: "iPhone"
    return WORDS.get(word) ?? (offset === 0 ? capitalize(word) : word)
  })
}

/** "CÔTE D'IVOIRE" → "Côte d'Ivoire", for countries, territories and carriers. */
export function formatProperName(name: string): string {
  if (!isInCapitals(name)) return name
  return (
    PLACES.get(name) ??
    name
      .toLowerCase()
      .replace(
        /\p{L}+/gu,
        (word, offset) =>
          WORDS.get(word) ?? (offset > 0 && LINKING_WORDS.has(word) ? word : capitalize(word)),
      )
  )
}

const collator = new Intl.Collator("fr", { numeric: true })

/** French alphabetical order: an accent does not send a name after the Z. */
export const compareNames = collator.compare
