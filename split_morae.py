import sqlite3

def split_into_morae(word):
    morae = []
    current_mora = ""

    for char in word:
        current_mora += char
        if char in "aeiou":
            morae.append(current_mora)
            current_mora = ""

    if current_mora:
        morae.append(current_mora)

    cumulative_morae = []
    for i in range(len(morae)):
        cumulative_morae.append("".join(morae[:i + 1]))

    return cumulative_morae

conn = sqlite3.connect("words.db")
cursor = conn.cursor()

cursor.execute("""
CREATE TABLE IF NOT EXISTS dict (
    id   INT         NOT NULL,
    word VARCHAR(15) NOT NULL,
    lipu VARCHAR(7)  NOT NULL,
    PRIMARY KEY (id)
)
""")

cursor.execute("""
CREATE TABLE IF NOT EXISTS morae (
    id INTEGER,
    mora TEXT,
    position INTEGER,
    PRIMARY KEY (id, mora)
)
""")

def insert_morae(word, morae_list):
    cursor.execute("SELECT id FROM dict WHERE word = ?", (word,))
    result = cursor.fetchone()
    if result:
        word_id = result[0]

        if word[0] not in "aeiou":
            cursor.execute(
                "INSERT OR REPLACE INTO morae (id, mora, position) VALUES (?, ?, ?)",
                (word_id, word[0], 0)
            )

        for index, mora in enumerate(morae_list):
            if word[0] in "aeiou":
                position = index
            else:
                if index == 0:
                    position = 1
                elif index == len(morae_list) - 1:
                    position = -1
                else:
                    position = index + 1
            cursor.execute(
                "INSERT OR REPLACE INTO morae (id, mora, position) VALUES (?, ?, ?)",
                (word_id, mora, position)
            )

if __name__ == "__main__":
    cursor.execute("SELECT word FROM dict")
    words = [row[0] for row in cursor.fetchall()]

    for word in words:
        morae_list = split_into_morae(word)
        insert_morae(word, morae_list)

    conn.commit()
    conn.close()

    print("Morae data for all words in the `dict` table has been inserted into the database.")