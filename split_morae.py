import sqlite3

# Corrected function to split a word into morae based on Toki Pona rules
def split_into_morae(word):
    morae = []
    current_mora = ""

    for char in word:
        current_mora += char
        if char in "aeiou":  # Vowel ends the current mora
            morae.append(current_mora)
            current_mora = ""

    if current_mora:  # Append any remaining characters as the last mora
        morae.append(current_mora)

    cumulative_morae = []
    for i in range(len(morae)):
        cumulative_morae.append("".join(morae[:i + 1]))

    return cumulative_morae

# Connect to SQLite database
conn = sqlite3.connect("words.db")
cursor = conn.cursor()

# Ensure the database exists and the `dict` table is created if it doesn't
cursor.execute("""
CREATE TABLE IF NOT EXISTS dict (
    id   INT         NOT NULL,
    word VARCHAR(15) NOT NULL,
    lipu VARCHAR(7)  NOT NULL,
    PRIMARY KEY (id)
)
""")

# Modify the table schema to store each mora as a separate row
cursor.execute("""
CREATE TABLE IF NOT EXISTS morae (
    id INTEGER,
    mora TEXT,
    position INTEGER,
    PRIMARY KEY (id, mora)
)
""")

# Adjusted logic to handle positions for words starting with vowels
def insert_morae(word, morae_list):
    cursor.execute("SELECT id FROM dict WHERE word = ?", (word,))
    result = cursor.fetchone()
    if result:
        word_id = result[0]

        # Add an entry for the first letter with position 0 if the word starts with a consonant
        if word[0] not in "aeiou":
            cursor.execute(
                "INSERT OR REPLACE INTO morae (id, mora, position) VALUES (?, ?, ?)",
                (word_id, word[0], 0)
            )

        for index, mora in enumerate(morae_list):
            if word[0] in "aeiou":
                position = index  # Adjust positions for words starting with vowels
            else:
                if index == 0:
                    position = 1  # First mora starts at position 1
                elif index == len(morae_list) - 1:
                    position = -1  # Full word
                else:
                    position = index + 1  # Intermediate mora count starts at 2
            cursor.execute(
                "INSERT OR REPLACE INTO morae (id, mora, position) VALUES (?, ?, ?)",
                (word_id, mora, position)
            )

# Remove the example usage and process all words in the `dict` table
if __name__ == "__main__":
    cursor.execute("SELECT word FROM dict")
    words = [row[0] for row in cursor.fetchall()]

    for word in words:
        morae_list = split_into_morae(word)
        insert_morae(word, morae_list)

    # Commit changes and close the connection
    conn.commit()
    conn.close()

    print("Morae data for all words in the `dict` table has been inserted into the database.")