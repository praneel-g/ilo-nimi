import sqlite3
import os

# Ensure the database exists and create the table if it doesn't
if not os.path.exists("words.db"):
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
    conn.commit()
    conn.close()

# Connect to the database
conn = sqlite3.connect("words.db")
db = conn.cursor()

books = ["pu", "ku suli", "ku lili"]
for book in books:
    with open(f"nimi/{book}.txt", "r") as file:
        for line in file:
            data = line.strip().split(" ")
            id = int(data[0], 16)-0xf1900
            word = data[5].lower()
            print(id, word, book)
            db.execute("INSERT OR REPLACE INTO dict (id, word, lipu) VALUES (?, ?, ?)", (id, word, book))

conn.commit()
conn.close()