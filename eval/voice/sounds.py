"""Which sound a word starts with, or a Spanish word ends with, read from its spelling. None = leave the word out."""
import re

_words = lambda text: frozenset(text.split())

EN_VOICED_TH = _words("""the this that these those they them their theirs there then than though thus thy thee thou thine therefore
 thence themselves themself thereby therein thereof thereafter thereupon theyre theyll theyve thats theres therell thenceforth""")
#: Names and spellings that are not said the way they are written.
EN_SKIP = _words("""thomas thompson thames thai thailand thais thyme theresa therese thom thomson thailands th
 von vs v van-der wagner wagnerian weimar werner wilhelm wolfgang weber wehrmacht wien wojciech wojtek wittgenstein wieland
 wenzel walther waldemar sure sugar sugary surely assure tsar tsunami tschaikowsky cello ciao caesar czech tv ts
 hour hours hourly honest honestly honesty honor honors honored honour honours honoured honorary honourable honorable
 heir heirs heiress herb herbs herbal bdsm f b t s w h fbi bbc""")
ES_SKIP = _words("""john james jean jack jones johnson jackson joseph jim joe jersey jazz jeans jeep jr jackie jason jeff jennifer
 jerry jessica jimmy johann johannes johnny jordan joyce judy jan jane janet jacques von van vs george georges gerald gerard
 gene general's the of and house home hollywood hall harry henry harvard hans hitler hip hop hardware hobby hockey holding
 hudson howard hugh hamilton hampshire harris helmut herbert heavy hong hawaii haifa halloween hamburg hannover hat her here
 high hill his hit hot how""")

EN_STARTS = (
    (r"w(?!r)(?!ho(?!a))", "W"), (r"v", "V"), (r"th", "TH"), (r"f", "F"), (r"b", "B"), (r"t", "T"), (r"s(?!h|ch)|c[eiy]", "S"),
    (r"h", "HX"), (r"(?!eu|ew|one|once|u[bfkmnst][aeiou])[aeiou]", "VOW"), (r"p(?!h|s|n)|[dmnrlyj]|g(?!n)|k(?!n)|c(?!e|i|y)|sh", "OTHER"),
)
ES_STARTS = (
    (r"[vb]", "B"), (r"h?(ue|ua|ui|ie)|io", None), (r"h?[aeiouáéíóú]", "VOW"), (r"j|g[eéií]", "HX"), (r"s(?!h)", "S"),
    (r"f", "F"), (r"t", "T"), (r"p(?!s|h)|[mnlrdy]|qu|g[aoulráóú]|c[aoulrháóú]", "OTHER"),
)

#: Russian, the learners' own language. It has no W and no TH, so its words only show what is said instead of them.
#: Soft consonants count as their hard twins, a learner brings both ("тин" for thin, "вест" for west). З is an S here: it is
#: what "зри" for three sounds like, and there is no Z class.
RU_STARTS = (
    # Not said as written: "счет" hushes, "все" and "второй" start with [f]. "У" is close to a learner's W.
    (r"т[счшщ]|[сз][жшчщ]|в[кпстфхцчшщ]|у", None),
    (r"т", "T"), (r"[сз]", "S"), (r"ф", "F"), (r"в", "V"), (r"б", "B"), (r"х", "HX"), (r"[аоэ]", "VOW"),
    # Ч, ц and щ are left out: they are too close to the noisy T of "tree".
    (r"[пкгдлмнржш]", "OTHER"),
)


def _first(rules, word: str) -> str | None:
    return next((sound for pattern, sound in rules if re.match(pattern, word)), None)


def english_start(word: str) -> str | None:
    if word in EN_SKIP or word in EN_VOICED_TH or len(word) < 2 or not re.fullmatch(r"[a-z']+", word):
        return None
    return "W" if word in ("one", "once", "one's", "ones") else _first(EN_STARTS, word)


def _spanish(word: str) -> bool:
    return word not in ES_SKIP and len(word) > 1 and re.fullmatch(r"[a-záéíóúüñ]+", word) is not None and not re.search(r"[wk]", word)


def spanish_start(word: str) -> str | None:
    return _first(ES_STARTS, word) if _spanish(word) else None


def spanish_end(word: str) -> str | None:
    if not _spanish(word) or re.search(r"sh|th|ph|ee|oo|tt|pp|ff", word):
        return None
    return _first(((r".*[oó]$", "O"), (r".*[aá]$", "A"), (r".*[eé]$", "E"), (r".*[nsldrzíiuúy]$", "OTHER")), word)


def russian_start(word: str) -> str | None:
    return _first(RU_STARTS, word) if re.fullmatch(r"[а-яё]{2,}", word) else None
