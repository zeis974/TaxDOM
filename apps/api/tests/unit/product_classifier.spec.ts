import { test } from "@japa/runner"

import { type IndexEntry, ProductClassifier } from "#lib/product_classifier"

function entry(name: string, ...codes: string[]): IndexEntry {
  return { name, codes, source: "vocabulary" }
}

test.group("Product classifier", () => {
  test("ignores accents, case, plurals and empty words", ({ assert }) => {
    const classifier = new ProductClassifier([entry("casque de vélo", "650610")])

    const [found] = classifier.classify("CASQUES VELO")

    assert.equal(found.prefix, "650610")
    assert.closeTo(found.confidence, 1, 0.001)
  })

  test("keeps apart a product with something and one without", ({ assert }) => {
    const classifier = new ProductClassifier([
      { name: "boisson sans sucre", codes: ["220210"], source: "learned" },
    ])

    assert.isTrue(classifier.classify("boisson sans sucre")[0].isSettled)
    assert.isFalse(classifier.classify("boisson avec sucre")[0]?.isSettled ?? false)
  })

  test("gives more weight to the first word, which names the thing itself", ({ assert }) => {
    const classifier = new ProductClassifier([
      entry("téléphone portable", "851713"),
      entry("housse de guitare", "420292"),
    ])

    assert.equal(classifier.classify("housse de téléphone")[0].prefix, "420292")
  })

  test("offers a confirmed name alone, whatever its neighbours", ({ assert }) => {
    const classifier = new ProductClassifier([
      { name: "chouchou", codes: ["621710"], source: "learned" },
      entry("chouchou coco", "170490"),
      entry("chouchou vert", "070999"),
    ])

    const found = classifier.classify("chouchous")

    assert.deepEqual(
      found.map(({ prefix, isSettled }) => ({ prefix, isSettled })),
      [{ prefix: "621710", isSettled: true }],
    )
  })

  test("offers the confirmed codes as they are, even under one heading", ({ assert }) => {
    const classifier = new ProductClassifier([
      { name: "chouchou", codes: ["392610", "392690"], source: "learned" },
    ])

    assert.deepEqual(
      classifier.classify("chouchou").map(({ prefix }) => prefix),
      ["392610", "392690"],
    )
  })

  test("offers a confirmed code once, even when another one covers it", ({ assert }) => {
    const classifier = new ProductClassifier([
      { name: "chouchou", codes: ["3926", "392610"], source: "learned" },
    ])

    assert.deepEqual(
      classifier.classify("chouchou").map(({ prefix }) => prefix),
      ["3926"],
    )
  })

  test("goes down the tree only as far as the names agree", ({ assert }) => {
    const split = new ProductClassifier([
      entry("lampe de bureau", "940521"),
      entry("lampe de chevet", "940529"),
    ])
    const agreed = new ProductClassifier([
      entry("lampe de bureau", "940521"),
      entry("lampe de chevet", "940521"),
    ])

    assert.equal(split.classify("lampe")[0].prefix, "9405")
    assert.equal(agreed.classify("lampe")[0].prefix, "940521")
  })

  test("offers every code when the material decides", ({ assert }) => {
    const classifier = new ProductClassifier([entry("beurrier", "6911", "6912")])

    assert.sameMembers(
      classifier.classify("beurrier").map(({ prefix }) => prefix),
      ["6911", "6912"],
    )
  })

  test("drops how much is bought, unless a name has this number", ({ assert }) => {
    const classifier = new ProductClassifier([
      entry("moto 125", "87112092"),
      entry("moto électrique", "871160"),
      entry("culotte en coton", "610821"),
    ])

    assert.equal(classifier.classify("moto 125")[0].prefix, "87112092")
    assert.equal(classifier.classify("lot de 3 culottes coton taille 38")[0].prefix, "610821")
  })

  test("finds nothing rather than a name that shares a stray word", ({ assert }) => {
    const classifier = new ProductClassifier([
      entry("pistolet à eau", "9503"),
      entry("chargeur sans fil", "850440"),
    ])

    assert.isEmpty(classifier.classify("tronçonneuse thermique à eau"))
    assert.isEmpty(classifier.classify("xyzzy"))
  })
})
