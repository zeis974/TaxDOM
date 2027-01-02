export type IndexSource =
  "learned" | "vocabulary" | "category" | "wikidata" | "reference" | "official" | "product"

/** A product name and the HS prefixes it falls under, several when its material or type decides. */
export type IndexEntry = { name: string; codes: string[]; source: IndexSource }

export type Classification = {
  /** 4 to 10 digits: as deep as the index agrees, never a guess. */
  prefix: string
  /** Closest name of the index under this prefix. */
  name: string
  /** Share of the votes, weighted by how well the names cover the query (0 to 1). */
  confidence: number
  /** An administrator confirmed this very name: nothing else is worth offering. */
  isSettled: boolean
}

/** "sans" is not one of them: "sans sucre" is the opposite of "avec sucre". */
const STOP_WORDS = new Set(
  "a au aux avec ce ces d dans de des du en et l la le les mon ou par pour sur un une vos".split(
    " ",
  ),
)

/** "lot de 3", "taille 38", "9 kg", "2 m²": how much is bought, not what. "3d" and "18650" stay. */
const QUANTITY =
  /\b(lot|pack|paquet|taille|pointure|x|t)? ?(de )?\d{1,4}([.,]\d+)? ?(kg|g|mg|l|cl|ml|m|cm|mm|m2|m²|w|v|ah|mah|go|to|gb|tb|pouces?|pieces?|pièces?|x)?(?![\p{L}\d])/giu

/** Names confirmed by hand are the most reliable, names of real products the least. */
const SOURCE_WEIGHT: Record<IndexSource, number> = {
  learned: 1,
  vocabulary: 1,
  category: 0.9,
  wikidata: 0.8,
  reference: 0.8,
  official: 0.7,
  product: 0.6,
}

/** French names start with the thing itself: "housse de téléphone" is a cover, not a phone. */
const HEAD_WEIGHT = 2.5
/** How much the words of a name that the query lacks count against it. */
const EXTRA_WORD_WEIGHT = 0.4
const NEIGHBOURS = 25
/** A name made of the same words as the query scores 1, give or take a rounding error. */
const EXACT = 0.999
/** Below, the closest name only shares a stray word with the query. */
const SCORE_FLOOR = 0.45
/** A name this far behind the closest one does not vote. */
const SCORE_RATIO = 0.6
/** A heading with fewer votes than this is not worth offering. */
const SHARE_FLOOR = 0.12
/** Agreement needed among the names that go deeper to follow them. */
const MAJORITY = 0.6

/** Same rules as `normalize` in `tools/build_product_index.py`, minus the empty words. */
export function tokenize(text: string): string[] {
  const plain = text.toLowerCase().replaceAll("œ", "oe").normalize("NFD").replace(/\p{M}/gu, "")
  return (plain.match(/[a-z0-9]+/g) ?? [])
    .filter((word) => !STOP_WORDS.has(word))
    .map((word) => word.replace(/(?<=[a-z]{3})[sx]$/, ""))
}

/** Two names with the same key are the same product. */
export function searchKey(text: string): string {
  return tokenize(text).join(" ")
}

type IndexedEntry = IndexEntry & { terms: string[]; weight: number }

/**
 * Finds the HS prefixes of a product name without any model: the closest names of the index vote
 * for their codes, and the votes are followed down the HS tree as long as they agree.
 */
export class ProductClassifier {
  private entries: IndexedEntry[]
  private postings = new Map<string, number[]>()

  constructor(entries: IndexEntry[]) {
    this.entries = entries.map((entry) => ({
      ...entry,
      terms: [...new Set(tokenize(entry.name))],
      weight: 0,
    }))
    this.entries.forEach(({ terms }, id) => {
      for (const term of terms) {
        const ids = this.postings.get(term)
        if (ids) ids.push(id)
        else this.postings.set(term, [id])
      }
    })
    for (const entry of this.entries) entry.weight = this.weightOf(entry.terms)
  }

  classify(query: string): Classification[] {
    // "Moto 125" is a name of the index: numbers are only dropped when no name has them
    let neighbours = this.findNeighbours([...new Set(tokenize(query))])
    if (!isExact(neighbours)) {
      const words = [...new Set(tokenize(query.replace(QUANTITY, " ")))]
      if (words.length > 0) neighbours = this.findNeighbours(words)
    }
    if (neighbours.length === 0) return []
    // Voting would widen the codes an administrator chose to the heading they share
    if (isConfirmed(neighbours[0])) return confirmedBy(neighbours)

    const votes = neighbours.flatMap(({ entry, score }) =>
      entry.codes.map((code) => ({
        code,
        name: entry.name,
        // Cubed, so that ten vague names do not outvote a close one
        value: (score ** 3 * SOURCE_WEIGHT[entry.source]) / entry.codes.length,
      })),
    )
    const total = sum(votes)
    return [...tally(votes, 4)]
      .map(([heading, headingVotes]) => ({
        prefix: descend(heading, headingVotes),
        // Votes keep the order of the neighbours, closest first
        name: headingVotes[0].name,
        isSettled: false,
        confidence: (sum(headingVotes) / total) * neighbours[0].score,
        share: sum(headingVotes) / total,
      }))
      .filter(({ share }) => share >= SHARE_FLOOR)
      .sort((a, b) => b.confidence - a.confidence)
      .map(({ share: _, ...classification }) => classification)
  }

  /**
   * Names closest to the query, best first. Only those equal to it when it is precise: a single
   * word ("projecteur") often names several things, so its neighbours still count.
   */
  private findNeighbours(terms: string[]) {
    const queryWeight = this.weightOf(terms)
    const matched = new Map<number, number>()
    terms.forEach((term, position) => {
      for (const id of this.postings.get(term) ?? []) {
        const isHead = position === 0 && this.entries[id].terms[0] === term
        const value = this.rarity(term) * (isHead ? HEAD_WEIGHT : 1)
        matched.set(id, (matched.get(id) ?? 0) + value)
      }
    })

    const scored = [...matched]
      .map(([id, value]) => {
        const entry = this.entries[id]
        const extra = Math.max(entry.weight - value, 0)
        return { entry, score: value / (queryWeight + EXTRA_WORD_WEIGHT * extra) }
      })
      .sort(
        (a, b) =>
          b.score - a.score || SOURCE_WEIGHT[b.entry.source] - SOURCE_WEIGHT[a.entry.source],
      )

    const confirmed = scored.filter(isConfirmed)
    if (confirmed.length > 0) return confirmed

    const best = scored[0]?.score ?? 0
    if (best < SCORE_FLOOR) return []
    if (isExact(scored) && terms.length > 1) return scored.filter(({ score }) => score > EXACT)
    return scored.slice(0, NEIGHBOURS).filter(({ score }) => score >= best * SCORE_RATIO)
  }

  private weightOf(terms: string[]): number {
    return terms.reduce(
      (total, term, position) => total + this.rarity(term) * (position === 0 ? HEAD_WEIGHT : 1),
      0,
    )
  }

  /** Inverse document frequency: "bluetooth" says more than "noir". */
  private rarity(term: string): number {
    const count = this.postings.get(term)?.length ?? 0
    return Math.log(1 + (this.entries.length - count + 0.5) / (count + 0.5))
  }
}

function isExact(neighbours: { score: number }[]): boolean {
  return neighbours.length > 0 && neighbours[0].score > EXACT
}

function isConfirmed({ entry, score }: { entry: IndexedEntry; score: number }): boolean {
  return entry.source === "learned" && score > EXACT
}

/** The codes of the confirmed names, as they were chosen. */
function confirmedBy(neighbours: { entry: IndexedEntry }[]): Classification[] {
  const names = new Map(
    neighbours.flatMap(({ entry }) => entry.codes.map((code) => [code, entry.name] as const)),
  )
  const codes = [...names.keys()]
  return (
    [...names]
      // A code inside another confirmed one would offer its lines twice
      .filter(([code]) => !codes.some((other) => other !== code && code.startsWith(other)))
      .map(([prefix, name]) => ({ prefix, name, confidence: 1, isSettled: true }))
  )
}

type Vote = { code: string; name: string; value: number }

function sum(votes: Vote[]): number {
  return votes.reduce((total, { value }) => total + value, 0)
}

function tally(votes: Vote[], length: number): Map<string, Vote[]> {
  return Map.groupBy(
    votes.filter(({ code }) => code.length >= length),
    ({ code }) => code.slice(0, length),
  )
}

/** Follows the votes down from `prefix` while most of them agree on the next level. */
function descend(prefix: string, votes: Vote[]): string {
  const deeper = votes.filter(({ code }) => code.length > prefix.length)
  // Names coded no deeper abstain, but they win when they are the majority
  if (sum(deeper) < sum(votes) / 2) return prefix
  for (const [child, childVotes] of tally(deeper, prefix.length + 2)) {
    if (sum(childVotes) >= sum(deeper) * MAJORITY) return descend(child, childVotes)
  }
  return prefix
}
