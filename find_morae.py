import sqlite3
import re

def validate_word(word):
    if word == 'n':
        return True

    pattern = re.compile(r'^[aeiou]|([aeiou]?([ptksmnljw]?[aeiou](n)?)+)$')
    disallowed_patterns = [r'ti', r'wo', r'wu', r'ji', r'nn', r'nm']

    if not pattern.match(word):
        return False

    for disallowed in disallowed_patterns:
        if re.search(disallowed, word):
            return False

    return True

def find_morae_combinations(word, allow_ku_suli=True, allow_ku_lili=True):
    if not validate_word(word):
        return {
            "word": word,
            "error": "Invalid Toki Pona word based on phonotactic rules.",
            "combinations": [],
            "mora_to_words": {},
            "mora_positions": {}
        }

    conn = sqlite3.connect("words.db")
    cursor = conn.cursor()

    cursor.execute("""
        SELECT id, word FROM dict
        WHERE lipu = 'pu'
        OR (lipu = 'ku suli' AND ?)
        OR (lipu = 'ku lili' AND ?)
    """, (allow_ku_suli, allow_ku_lili))
    allowed_rows = cursor.fetchall()
    allowed_ids = set(row[0] for row in allowed_rows)

    cursor.execute("""
        SELECT DISTINCT mora FROM morae
        WHERE id IN ({})
    """.format(",".join("?" * len(allowed_ids))), tuple(allowed_ids))
    unique_morae = [row[0] for row in cursor.fetchall()]

    def construct_word(remaining_word, current_combination):
        if not remaining_word:
            return [current_combination]

        combinations = []
        for mora in unique_morae:
            if remaining_word.startswith(mora):
                combinations.extend(
                    construct_word(remaining_word[len(mora):], current_combination + [mora])
                )
        return combinations

    combinations = construct_word(word, [])
    combinations = sorted(combinations, key=len, reverse=True)

    mora_to_words = {}
    mora_positions = {}

    cursor.execute("""
        SELECT dict.word, morae.mora, morae.position
        FROM morae
        JOIN dict ON morae.id = dict.id
        WHERE morae.id IN ({})
    """.format(",".join("?" * len(allowed_ids))), tuple(allowed_ids))
    for word_entry, mora, position in cursor.fetchall():
        if mora not in mora_to_words:
            mora_to_words[mora] = []
        mora_to_words[mora].append({
            "word": word_entry,
            "position": position
        })
        if mora not in mora_positions:
            mora_positions[mora] = position

    conn.close()

    return {
        "word": word,
        "combinations": combinations,
        "mora_to_words": mora_to_words,
        "mora_positions": mora_positions
    }
