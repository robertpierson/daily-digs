"""Grow the answer bank from WordNet (open dictionary) + word frequency.

Writes tools/extras.json: extra valid answers per prompt that aren't in prompts.js,
each with its word frequency (zipf; higher = more common in English).

    pip install nltk wordfreq
    python tools/expand.py
"""
import json, re, subprocess, sys
from pathlib import Path

import nltk
from nltk.corpus import wordnet as wn
from wordfreq import zipf_frequency

for pkg in ("wordnet", "cmudict"):
    nltk.download(pkg, quiet=True)
from nltk.corpus import cmudict

ROOT = Path(__file__).resolve().parent.parent

# prompt -> WordNet synsets whose hyponyms (all depths) are valid answers
ROOTS = {
    "Name a fruit": ["edible_fruit.n.01"],
    "Name something you find in a kitchen": ["kitchen_utensil.n.01", "kitchen_appliance.n.01", "cookware.n.01", "cutlery.n.02", "tableware.n.01", "crockery.n.01"],
    "Name a color": ["chromatic_color.n.01", "achromatic_color.n.01"],
    "Name a sport": ["sport.n.01"],
    "Name a vegetable": ["vegetable.n.01"],
    "Name a body part": ["external_body_part.n.01", "organ.n.01", "bone.n.01", "muscle.n.01", "gland.n.01", "articulation.n.02"],
    "Name a musical instrument": ["musical_instrument.n.01"],
    "Name a country in Europe": ["european_country.n.01"],
    "Name a breakfast food": ["breakfast_food.n.01", "cereal.n.03", "pancake.n.01", "egg.n.02"],
    "Name a dog breed": ["dog.n.01"],
    "Name something in space": ["celestial_body.n.01", "constellation.n.02", "galaxy.n.03", "spacecraft.n.01"],
    "Name something that has wheels": ["wheeled_vehicle.n.01"],
    "Name a type of tree": ["tree.n.01"],
    "Name a board game": ["board_game.n.01"],
    "Name something in a bathroom": ["toiletry.n.01", "bathroom_fixture.n.01"],
    "Name a bird": ["bird.n.01"],
    "Name an ocean animal": ["fish.n.01", "aquatic_mammal.n.01", "crustacean.n.01", "mollusk.n.01", "echinoderm.n.01", "coelenterate.n.01"],
    "Name a job": ["professional.n.01", "skilled_worker.n.01", "craftsman.n.03", "health_professional.n.01", "scientist.n.01", "entertainer.n.01"],
    "Name a mammal": ["mammal.n.01"],
    "Name a country in Asia": ["asian_country.n.01"],
    "Name a farm animal": ["livestock.n.01", "domestic_fowl.n.01", "bovine.n.01", "swine.n.01", "sheep.n.01", "goat.n.01"],
    "Name a candy": ["candy.n.01"],
    "Name a kind of weather": ["weather.n.01", "atmospheric_phenomenon.n.01", "precipitation.n.03", "storm.n.01", "wind.n.01"],
    "Name a holiday": ["holiday.n.01", "religious_holiday.n.01"],
    "Name a shape": ["polygon.n.01", "polyhedron.n.01", "ellipse.n.01"],
    "Name a flower": ["flower.n.01"],
    "Name a vehicle": ["vehicle.n.01"],
    "Name a cheese": ["cheese.n.01"],
    "Name a dessert": ["dessert.n.01", "cake.n.03", "pie.n.01", "pudding.n.01", "cookie.n.01", "pastry.n.02"],
    "Name something you plug in": ["home_appliance.n.01", "electronic_equipment.n.01", "lamp.n.02"],
    "Name a famous scientist": ["scientist.n.01"],
    "Name something in a garden": ["garden_tool.n.01", "flower.n.01", "herb.n.01"],
    "Name a sandwich": ["sandwich.n.01"],
    "Name a hobby": ["hobby.n.01", "pastime.n.01"],
}

# family-friendly: never accept these as answers
BLOCK = set("""penis cock dick prick testis testicle testes genitalia genital genitals vagina vulva clitoris
scrotum labium labia pussy twat cunt tit tits titty boob boobs knocker knockers bollock ballock pudendum
pudenda phallus foreskin glans prepuce family jewels crotch nooky""".split())

OK = re.compile(r"^[a-z][a-z '\-]{1,28}[a-z]$")


def norm(s):
    return re.sub(r"[^a-z0-9]+", "", s.lower())


# prompts where proper names (people, places, stars, feasts) are fair answers
INSTANCES = {"Name a country in Europe", "Name a country in Asia", "Name something in space", "Name a holiday", "Name a famous scientist"}
GENERIC = 5.2  # zipf; extras this common are usually vague words ("right", "set", "head"), not answers


def lemmas_under(name, instances):
    syn = wn.synset(name)
    out = []
    for s in syn.closure(lambda x: x.hyponyms() + x.instance_hyponyms()):
        is_instance = bool(s.instance_hypernyms())
        names = [l.name().replace("_", " ") for l in s.lemmas()]
        if is_instance:
            if not instances:
                continue
            # proper names only, and no person whose name is an everyday word ("James", "Brown")
            names = [n for n in names if n[:1].isupper() and (" " in n or zipf_frequency(n, "en") < 4.3)]
            # "Albert Einstein" -> also accept "Einstein", unless the surname is an everyday word ("Black")
            names += [n.split()[-1] for n in names if " " in n and zipf_frequency(n.split()[-1], "en") < 4.3]
        names = [n.lower() for n in names]
        names = [n for n in names if OK.match(n) and not set(n.split()) & BLOCK and n != "private parts"]
        if names:
            out.append(names)
    return out


def rhymes(ending=("IH1", "G")):
    d = cmudict.dict()
    out = []
    for w, prons in d.items():
        if any(tuple(p[-2:]) == ending for p in prons) and w.isalpha() and w != "dig":
            out.append([w])
    return out


def under_words():
    seen = set()
    for s in wn.all_synsets():
        for l in s.lemmas():
            n = l.name().lower()
            if n.startswith("under") and n.isalpha() and len(n) > 6:
                seen.add(n)
    return [[w] for w in sorted(seen)]


def curated():
    js = "const P = require(process.argv[1]); console.log(JSON.stringify(P));"
    raw = subprocess.check_output(["node", "-e", js, str(ROOT / "prompts.js")], text=True)
    return {p["q"]: p["a"] for p in json.loads(raw)}


def main():
    cur = curated()
    extras = {}
    sources = dict((q, lambda r=r, q=q: [n for name in r for n in lemmas_under(name, q in INSTANCES)]) for q, r in ROOTS.items())
    sources["Name a word that rhymes with DIG"] = rhymes
    sources["Name a word that starts with UNDER"] = under_words
    for q, fn in sources.items():
        assert q in cur, f"unknown prompt: {q}"
        have = {norm(a) for entry in cur[q].split(",") for a in entry.split("/")}
        seen, rows = set(), []
        for names in fn():
            if any(norm(n) in have for n in names):
                continue  # already a curated answer
            names = [n for n in names if norm(n) not in seen]
            if not names:
                continue
            seen |= {norm(n) for n in names}
            f = round(max(zipf_frequency(n, "en") for n in names), 2)
            if f < GENERIC:
                rows.append({"a": names, "f": f})
        rows.sort(key=lambda r: -r["f"])
        extras[q] = rows
        print(f"{q:42} +{len(rows):5}  e.g. {', '.join(r['a'][0] for r in rows[:6])}", file=sys.stderr)
    (ROOT / "tools" / "extras.json").write_text(json.dumps(extras, indent=0), encoding="utf-8")
    print("total extras:", sum(len(v) for v in extras.values()), file=sys.stderr)


if __name__ == "__main__":
    main()
